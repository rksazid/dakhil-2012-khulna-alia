"use server";

import prisma from "@/lib/prisma";
import {
  hashPassword,
  verifyPassword,
  setSessionCookie,
  clearSessionCookie,
  getCurrentUser,
  requireAuth,
} from "@/lib/auth";
import { deleteFromVercelBlob } from "@/lib/blob";
import { logActivity } from "@/lib/activity-logger";
import { Role } from "@prisma/client";
import { revalidatePath } from "next/cache";

export async function loginAction(formData: FormData) {
  try {
    const identifier = (formData.get("identifier") as string)?.trim();
    const password = (formData.get("password") as string)?.trim();

    if (!identifier || !password) {
      return { success: false, error: "মোবাইল নম্বর অথবা ইমেইল এবং পাসওয়ার্ড আবশ্যক।" };
    }

    // Find by phone or email
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ phone: identifier }, { email: identifier }],
      },
    });

    if (!user) {
      return { success: false, error: "মোবাইল নম্বর/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।" };
    }

    if (!user.isActive) {
      return { success: false, error: "আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত আছে। প্রশাসকের সাথে যোগাযোগ করুন।" };
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return { success: false, error: "মোবাইল নম্বর/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।" };
    }

    await setSessionCookie({
      userId: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl,
    });

    return { success: true, role: user.role };
  } catch (err: unknown) {
    console.error("Login error:", err);
    return { success: false, error: "লগইন করার সময় একটি ত্রুটি ঘটেছে।" };
  }
}

export async function registerAction(formData: FormData) {
  try {
    const name = (formData.get("name") as string)?.trim();
    const phone = (formData.get("phone") as string)?.trim();
    const email = (formData.get("email") as string)?.trim() || null;
    const password = (formData.get("password") as string)?.trim();
    const userType = (formData.get("userType") as string)?.trim() || "BATCH_MEMBER";
    const bloodGroup = (formData.get("bloodGroup") as string)?.trim() || null;
    const studentGroup = (formData.get("studentGroup") as string)?.trim() || null;
    const classRoll = (formData.get("classRoll") as string)?.trim() || null;
    const classroom = (formData.get("classroom") as string)?.trim() || null;
    const avatarUrl = (formData.get("avatarUrl") as string)?.trim() || null;
    const thumbnailUrl = (formData.get("thumbnailUrl") as string)?.trim() || null;
    const occupation = (formData.get("occupation") as string)?.trim() || null;
    const workplace = (formData.get("workplace") as string)?.trim() || null;
    const presentAddress = (formData.get("presentAddress") as string)?.trim() || null;
    const bio = (formData.get("bio") as string)?.trim() || null;

    if (!name || !phone || !password) {
      return { success: false, error: "নাম, মোবাইল নম্বর এবং পাসওয়ার্ড আবশ্যক।" };
    }

    if (password.length < 6) {
      return { success: false, error: "পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।" };
    }

    // Check existing phone
    const existingPhone = await prisma.user.findUnique({
      where: { phone },
    });
    if (existingPhone) {
      return { success: false, error: "এই মোবাইল নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট রয়েছে।" };
    }

    // Check existing email if provided
    if (email) {
      const existingEmail = await prisma.user.findUnique({
        where: { email },
      });
      if (existingEmail) {
        return { success: false, error: "এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট রয়েছে।" };
      }
    }

    const passwordHash = await hashPassword(password);

    // If this is the very first user in the database, automatically make them SUPER_ADMIN
    const userCount = await prisma.user.count();
    const assignedRole = userCount === 0 ? Role.SUPER_ADMIN : Role.MEMBER;

    const newUser = await prisma.user.create({
      data: {
        name,
        phone,
        email,
        passwordHash,
        avatarUrl,
        thumbnailUrl,
        bloodGroup,
        studentGroup,
        classRoll,
        classroom,
        occupation,
        workplace,
        presentAddress,
        bio,
        userType,
        role: assignedRole,
        isActive: true,
      },
    });

    if (assignedRole === Role.SUPER_ADMIN) {
      await prisma.activityLog.create({
        data: {
          action: "CREATE_USER",
          entityType: "USER",
          entityId: newUser.id,
          performedByUserId: newUser.id,
          details: JSON.stringify({
            summary: `প্রাথমিক সুপার অ্যাডমিন হিসেবে নিবন্ধিত হয়েছেন: ${newUser.name} (${newUser.phone})`,
          }),
        },
      });
    }

    await setSessionCookie({
      userId: newUser.id,
      name: newUser.name,
      phone: newUser.phone,
      email: newUser.email,
      role: newUser.role,
      avatarUrl: newUser.avatarUrl,
    });

    return { success: true, role: assignedRole };
  } catch (err: unknown) {
    console.error("Register error:", err);
    return { success: false, error: "নিবন্ধন করার সময় ত্রুটি ঘটেছে।" };
  }
}

export async function logoutAction() {
  await clearSessionCookie();
  return { success: true };
}

export async function updateProfileAction(formData: FormData) {
  try {
    const user = await requireAuth();

    const name = (formData.get("name") as string)?.trim() || user.name;
    const email = (formData.get("email") as string)?.trim() || null;
    const userType = (formData.get("userType") as string)?.trim();
    const bloodGroup = (formData.get("bloodGroup") as string)?.trim() || null;
    const studentGroup = (formData.get("studentGroup") as string)?.trim() || null;
    const classRoll = (formData.get("classRoll") as string)?.trim() || null;
    const classroom = (formData.get("classroom") as string)?.trim() || null;
    const occupation = (formData.get("occupation") as string)?.trim() || null;
    const workplace = (formData.get("workplace") as string)?.trim() || null;
    const presentAddress = (formData.get("presentAddress") as string)?.trim() || null;
    const permanentAddress = (formData.get("permanentAddress") as string)?.trim() || null;
    const bio = (formData.get("bio") as string)?.trim() || null;
    const avatarUrl = (formData.get("avatarUrl") as string)?.trim() || user.avatarUrl;
    const thumbnailUrl = (formData.get("thumbnailUrl") as string)?.trim() || (user as { thumbnailUrl?: string | null }).thumbnailUrl || null;
    const bannerUrl = (formData.get("bannerUrl") as string)?.trim() || null;
    const showPhoneInDirectory = formData.get("showPhoneInDirectory") === "true";
    const showEmailInDirectory = formData.get("showEmailInDirectory") === "true";

    // If email is changing, check uniqueness
    if (email && email !== user.email) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== user.id) {
        return { success: false, error: "এই ইমেইলটি অন্য একজন ব্যবহার করছেন।" };
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        name,
        email,
        bloodGroup,
        studentGroup,
        classRoll,
        classroom,
        occupation,
        workplace,
        presentAddress,
        permanentAddress,
        bio,
        ...(userType ? { userType } : {}),
        avatarUrl,
        thumbnailUrl,
        bannerUrl,
        showPhoneInDirectory,
        showEmailInDirectory,
      },
    });

    // Delete any replaced avatars, thumbnails, or banners from Vercel Object Storage
    const urlsToDelete: string[] = [];
    if (user.avatarUrl && avatarUrl && user.avatarUrl !== avatarUrl) {
      urlsToDelete.push(user.avatarUrl);
    }
    const oldThumb = (user as { thumbnailUrl?: string | null }).thumbnailUrl;
    if (oldThumb && thumbnailUrl && oldThumb !== thumbnailUrl) {
      urlsToDelete.push(oldThumb);
    }
    const oldBanner = (user as { bannerUrl?: string | null }).bannerUrl;
    if (oldBanner && bannerUrl && oldBanner !== bannerUrl) {
      urlsToDelete.push(oldBanner);
    }
    if (urlsToDelete.length > 0) {
      await deleteFromVercelBlob(urlsToDelete);
    }

    await setSessionCookie({
      userId: user.id,
      name,
      phone: user.phone,
      email,
      role: user.role,
      avatarUrl,
    });

    revalidatePath("/dashboard");
    revalidatePath("/members");
    return { success: true };
  } catch (err: unknown) {
    console.error("Update profile error:", err);
    return { success: false, error: "প্রোফাইল আপডেট ব্যর্থ হয়েছে।" };
  }
}

export async function changePasswordAction(formData: FormData) {
  try {
    const user = await requireAuth();

    const currentPassword = (formData.get("currentPassword") as string) || "";
    const newPassword = (formData.get("newPassword") as string) || "";
    const confirmPassword = (formData.get("confirmPassword") as string) || "";

    if (!currentPassword || !newPassword || !confirmPassword) {
      return { success: false, error: "বর্তমান ও নতুন পাসওয়ার্ডের সব ঘর পূরণ করুন।" };
    }

    if (newPassword.length < 6) {
      return { success: false, error: "নতুন পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।" };
    }

    if (newPassword !== confirmPassword) {
      return { success: false, error: "নতুন পাসওয়ার্ড ও নিশ্চিতকরণ পাসওয়ার্ড মিলছে না।" };
    }

    if (currentPassword === newPassword) {
      return { success: false, error: "নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের চেয়ে ভিন্ন হতে হবে।" };
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, passwordHash: true },
    });

    if (!dbUser) {
      return { success: false, error: "ব্যবহারকারী পাওয়া যায়নি।" };
    }

    const isCurrentValid = await verifyPassword(currentPassword, dbUser.passwordHash);
    if (!isCurrentValid) {
      return { success: false, error: "বর্তমান পাসওয়ার্ডটি সঠিক নয়।" };
    }

    const newPasswordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newPasswordHash },
    });

    await logActivity({
      action: "CHANGE_PASSWORD",
      entityType: "USER",
      entityId: user.id,
      performedByUserId: user.id,
      details: {
        memberName: dbUser.name,
        summary: `${dbUser.name} নিজের অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করেছেন।`,
      },
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Change password error:", err);
    return { success: false, error: "পাসওয়ার্ড পরিবর্তন করতে সমস্যা হয়েছে।" };
  }
}
