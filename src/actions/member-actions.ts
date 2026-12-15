"use server";

import prisma from "@/lib/prisma";
import { requireRole, hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/activity-logger";
import { deleteFromVercelBlob } from "@/lib/blob";
import { Role, CommitmentStatus, PaymentStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";

export async function createMemberAction(formData: FormData) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN]);

    const name = (formData.get("name") as string)?.trim();
    const rawPhone = (formData.get("phone") as string)?.trim();
    const email = (formData.get("email") as string)?.trim() || null;
    const rawPassword = (formData.get("password") as string)?.trim();
    const password = rawPassword && rawPassword.length >= 6 ? rawPassword : "Password123!";
    const role = (formData.get("role") as Role) || Role.MEMBER;
    const userType = (formData.get("userType") as string)?.trim() || "BATCH_MEMBER";
    const isAnonymous = userType === "ANONYMOUS" || formData.get("isAnonymous") === "true";
    const bloodGroup = (formData.get("bloodGroup") as string)?.trim() || null;
    const studentGroup = (formData.get("studentGroup") as string)?.trim() || null;
    const classRoll = (formData.get("classRoll") as string)?.trim() || null;
    const classroom = (formData.get("classroom") as string)?.trim() || null;
    const avatarUrl = (formData.get("avatarUrl") as string)?.trim() || null;
    const thumbnailUrl = (formData.get("thumbnailUrl") as string)?.trim() || null;
    const bannerUrl = (formData.get("bannerUrl") as string)?.trim() || null;
    const occupation = (formData.get("occupation") as string)?.trim() || null;
    const workplace = (formData.get("workplace") as string)?.trim() || null;
    const presentAddress = (formData.get("presentAddress") as string)?.trim() || null;
    const permanentAddress = (formData.get("permanentAddress") as string)?.trim() || null;
    const bio = (formData.get("bio") as string)?.trim() || null;
    const initialFundId = (formData.get("initialFundId") as string)?.trim() || null;
    const initialCommitment = parseFloat(formData.get("initialCommitment") as string) || 0;

    if (!name || (!isAnonymous && !rawPhone)) {
      return { success: false, error: "সদস্যের নাম এবং মোবাইল নম্বর আবশ্যক।" };
    }

    const phone =
      rawPhone ||
      `anon_${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`;

    // Check unique phone
    if (!phone.startsWith("anon_") && !phone.startsWith("offline_")) {
      const existingPhone = await prisma.user.findUnique({ where: { phone } });
      if (existingPhone) {
        return { success: false, error: "এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একজন সদস্য নিবন্ধিত আছেন।" };
      }
    }

    // Check unique email
    if (email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        return { success: false, error: "এই ইমেইল ঠিকানাটি ইতিমধ্যে ব্যবহৃত হচ্ছে।" };
      }
    }

    const passwordHash = await hashPassword(password);

    const newUser = await prisma.user.create({
      data: {
        name,
        phone,
        email,
        passwordHash,
        role,
        userType,
        avatarUrl,
        thumbnailUrl,
        bannerUrl,
        bloodGroup,
        studentGroup,
        classRoll,
        classroom,
        occupation,
        workplace,
        presentAddress,
        permanentAddress,
        bio,
        isActive: true,
        isClaimed: !isAnonymous && !phone.startsWith("offline_"),
        isAnonymous,
        showPhoneInDirectory: !isAnonymous,
        showEmailInDirectory: !isAnonymous,
      },
    });

    // If initial commitment selected
    if (initialFundId && initialCommitment > 0) {
      await prisma.fundCommitment.create({
        data: {
          fundId: initialFundId,
          userId: newUser.id,
          committedAmount: initialCommitment,
          startMonth: "অক্টোবর-২৬",
          status: CommitmentStatus.ACTIVE,
        },
      });
    }

    await logActivity({
      action: "CREATE_USER",
      entityType: "USER",
      entityId: newUser.id,
      performedByUserId: admin.id,
      details: {
        memberName: name,
        phone,
        role,
        summary: `অ্যাডমিন কর্তৃক নতুন সদস্য "${name}" (${phone}) তৈরি করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    revalidatePath("/admin/ledger");
    revalidatePath("/members");
    revalidatePath("/");
    revalidatePath("/ledger/share", "layout");
    return { success: true, userId: newUser.id };
  } catch (err: unknown) {
    console.error("Create member error:", err);
    return { success: false, error: "সদস্য তৈরি করতে ব্যর্থ হয়েছে।" };
  }
}

export async function updateMemberDetailsAction(userId: string, formData: FormData) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN]);

    const oldUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!oldUser) {
      return { success: false, error: "সদস্য খুঁজে পাওয়া যায়নি।" };
    }

    const name = (formData.get("name") as string)?.trim() || oldUser.name;
    const rawPhone = (formData.get("phone") as string)?.trim();
    const rawIsClaimed = formData.get("isClaimed");
    const commitmentFundId = (formData.get("commitmentFundId") as string)?.trim();
    const committedAmountRaw = formData.get("committedAmount") as string;
    const email = (formData.get("email") as string)?.trim() || null;
    const role = (formData.get("role") as Role) || oldUser.role;
    const userType = (formData.get("userType") as string)?.trim() || oldUser.userType;
    const bloodGroup = (formData.get("bloodGroup") as string)?.trim() || null;
    const studentGroup = (formData.get("studentGroup") as string)?.trim() || null;
    const classRoll = (formData.get("classRoll") as string)?.trim() || null;
    const classroom = (formData.get("classroom") as string)?.trim() || null;
    const avatarUrl = (formData.get("avatarUrl") as string)?.trim() || null;
    const thumbnailUrl = (formData.get("thumbnailUrl") as string)?.trim() || null;
    const bannerUrl = (formData.get("bannerUrl") as string)?.trim() || null;
    const occupation = (formData.get("occupation") as string)?.trim() || null;
    const workplace = (formData.get("workplace") as string)?.trim() || null;
    const presentAddress = (formData.get("presentAddress") as string)?.trim() || null;
    const permanentAddress = (formData.get("permanentAddress") as string)?.trim() || null;
    const bio = (formData.get("bio") as string)?.trim() || null;
    const newPassword = (formData.get("newPassword") as string)?.trim();
    const isActive = formData.get("isActive") === "true";
    const isAnonymousPresent = formData.get("isAnonymousPresent") === "true";
    const rawIsAnonymous = formData.get("isAnonymous") === "true";
    const isAnonymous =
      userType === "ANONYMOUS"
        ? true
        : isAnonymousPresent
        ? rawIsAnonymous
        : oldUser.isAnonymous;

    // Determine account claimed / offline status
    let isClaimed = oldUser.isClaimed;
    if (rawIsClaimed !== null && rawIsClaimed !== undefined) {
      isClaimed = rawIsClaimed === "true";
    }

    // Determine phone number
    let phone: string;
    if (!isClaimed) {
      // Offline / Anonymous placeholder member:
      // If phone is left empty or removed by admin, assign a clean pseudo-phone so unique constraint passes
      if (!rawPhone || rawPhone.startsWith("offline_") || rawPhone.startsWith("anon_")) {
        const prefix = isAnonymous ? "anon_" : "offline_";
        phone =
          oldUser.phone.startsWith("offline_") || oldUser.phone.startsWith("anon_")
            ? oldUser.phone
            : `${prefix}${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`;
      } else {
        phone = rawPhone;
      }
    } else {
      // Registered member: requires a valid phone number
      if (!rawPhone) {
        return { success: false, error: "নিবন্ধিত অ্যাকাউন্টের জন্য মোবাইল নম্বর আবশ্যক।" };
      }
      phone = rawPhone;
    }

    // Validate phone uniqueness if changed and not a pseudo-phone
    if (phone !== oldUser.phone && !phone.startsWith("offline_") && !phone.startsWith("anon_")) {
      const existingPhone = await prisma.user.findUnique({ where: { phone } });
      if (existingPhone && existingPhone.id !== userId) {
        return { success: false, error: "এই মোবাইল নম্বরটি অন্য একজন সদস্যের অ্যাকাউন্টে রয়েছে।" };
      }
    }

    // Validate email uniqueness if changed
    if (email && email !== oldUser.email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail && existingEmail.id !== userId) {
        return { success: false, error: "এই ইমেইলটি অন্য একজন সদস্যের অ্যাকাউন্টে রয়েছে।" };
      }
    }

    // Prepare update data
    const updateData: {
      name: string;
      phone: string;
      email: string | null;
      role: Role;
      userType: string;
      bloodGroup: string | null;
      studentGroup: string | null;
      classRoll: string | null;
      classroom: string | null;
      avatarUrl: string | null;
      thumbnailUrl: string | null;
      bannerUrl: string | null;
      occupation: string | null;
      workplace: string | null;
      presentAddress: string | null;
      permanentAddress: string | null;
      bio: string | null;
      isActive: boolean;
      isClaimed: boolean;
      isAnonymous: boolean;
      passwordHash?: string;
    } = {
      name,
      phone,
      email,
      role,
      userType,
      bloodGroup,
      studentGroup,
      classRoll,
      classroom,
      avatarUrl,
      thumbnailUrl,
      bannerUrl,
      occupation,
      workplace,
      presentAddress,
      permanentAddress,
      bio,
      isActive,
      isClaimed,
      isAnonymous,
    };

    if (newPassword && newPassword.length >= 6) {
      updateData.passwordHash = await hashPassword(newPassword);
    }

    // Prevent removing own super admin status if this admin is editing themselves
    if (oldUser.id === admin.id && role !== Role.SUPER_ADMIN) {
      return { success: false, error: "নিজের সুপার অ্যাডমিন পদবি পরিবর্তন করা যাবে না।" };
    }

    await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    // Update or set monthly fund commitment if provided
    if (commitmentFundId && committedAmountRaw !== null && committedAmountRaw !== undefined && committedAmountRaw !== "") {
      const parsedAmount = parseFloat(committedAmountRaw);
      if (!isNaN(parsedAmount) && parsedAmount >= 0) {
        await prisma.fundCommitment.upsert({
          where: {
            fundId_userId: { fundId: commitmentFundId, userId },
          },
          create: {
            fundId: commitmentFundId,
            userId,
            committedAmount: parsedAmount,
            startMonth: "অক্টোবর-২৪",
            status: CommitmentStatus.ACTIVE,
          },
          update: {
            committedAmount: parsedAmount,
            status: CommitmentStatus.ACTIVE,
          },
        });
      }
    }

    // Delete any replaced avatar, thumbnail, or banner from Vercel Object Storage
    const urlsToDelete: string[] = [];
    if (oldUser.avatarUrl && avatarUrl && oldUser.avatarUrl !== avatarUrl) {
      urlsToDelete.push(oldUser.avatarUrl);
    }
    if (oldUser.thumbnailUrl && thumbnailUrl && oldUser.thumbnailUrl !== thumbnailUrl) {
      urlsToDelete.push(oldUser.thumbnailUrl);
    }
    if (oldUser.bannerUrl && bannerUrl && oldUser.bannerUrl !== bannerUrl) {
      urlsToDelete.push(oldUser.bannerUrl);
    }
    if (urlsToDelete.length > 0) {
      await deleteFromVercelBlob(urlsToDelete);
    }

    const beforeDiff: Record<string, unknown> = {};
    const afterDiff: Record<string, unknown> = {};
    if (oldUser.name !== name) { beforeDiff["নাম"] = oldUser.name; afterDiff["নাম"] = name; }
    if (oldUser.isClaimed !== isClaimed) {
      beforeDiff["অ্যাকাউন্টের ধরন"] = oldUser.isClaimed ? "নিবন্ধিত" : "অফলাইন";
      afterDiff["অ্যাকাউন্টের ধরন"] = isClaimed ? "নিবন্ধিত" : "অফলাইন";
    }
    if (oldUser.isAnonymous !== isAnonymous) {
      beforeDiff["আনোনিমাস মোড"] = oldUser.isAnonymous ? "গোপন দাতা" : "সাধারণ";
      afterDiff["আনোনিমাস মোড"] = isAnonymous ? "গোপন দাতা" : "সাধারণ";
    }
    if (oldUser.phone !== phone) { beforeDiff["মোবাইল"] = oldUser.phone; afterDiff["মোবাইল"] = phone; }
    if (oldUser.email !== email) { beforeDiff["ইমেইল"] = oldUser.email || "-"; afterDiff["ইমেইল"] = email || "-"; }
    if (oldUser.role !== role) { beforeDiff["রোল"] = oldUser.role; afterDiff["রোল"] = role; }
    if (oldUser.bloodGroup !== bloodGroup) { beforeDiff["রক্তের গ্রুপ"] = oldUser.bloodGroup || "-"; afterDiff["রক্তের গ্রুপ"] = bloodGroup || "-"; }
    if (oldUser.studentGroup !== studentGroup) { beforeDiff["বিভাগ"] = oldUser.studentGroup || "-"; afterDiff["বিভাগ"] = studentGroup || "-"; }
    if (oldUser.classRoll !== classRoll) { beforeDiff["ক্লাস রোল"] = oldUser.classRoll || "-"; afterDiff["ক্লাস রোল"] = classRoll || "-"; }
    if (oldUser.classroom !== classroom) { beforeDiff["শাখা"] = oldUser.classroom || "-"; afterDiff["শাখা"] = classroom || "-"; }
    if (oldUser.avatarUrl !== avatarUrl) {
      beforeDiff["প্রোফাইল ছবি"] = oldUser.avatarUrl ? "সংযুক্ত ছিল" : "ছিল না";
      afterDiff["প্রোফাইল ছবি"] = avatarUrl ? "নতুন ছবি আপলোড" : "ছবি সরানো হয়েছে";
    }
    if (oldUser.occupation !== occupation) { beforeDiff["পেশা"] = oldUser.occupation || "-"; afterDiff["পেশা"] = occupation || "-"; }
    if (oldUser.workplace !== workplace) { beforeDiff["কর্মস্থল"] = oldUser.workplace || "-"; afterDiff["কর্মস্থল"] = workplace || "-"; }
    if (oldUser.presentAddress !== presentAddress) { beforeDiff["বর্তমান ঠিকানা"] = oldUser.presentAddress || "-"; afterDiff["বর্তমান ঠিকানা"] = presentAddress || "-"; }

    await logActivity({
      action: "UPDATE_USER_DETAILS",
      entityType: "USER",
      entityId: userId,
      performedByUserId: admin.id,
      details: {
        memberName: name,
        phone,
        role,
        before: Object.keys(beforeDiff).length > 0 ? beforeDiff : undefined,
        after: Object.keys(afterDiff).length > 0 ? afterDiff : undefined,
        summary: `সদস্য "${name}"-এর তথ্য অ্যাডমিন প্যানেল থেকে সফলভাবে হালনাগাদ করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    revalidatePath("/admin/ledger");
    revalidatePath("/members");
    revalidatePath("/");
    revalidatePath("/ledger/share", "layout");
    return { success: true };
  } catch (err: unknown) {
    console.error("Update member details error:", err);
    return { success: false, error: "সদস্য তথ্য আপডেট করতে ব্যর্থ হয়েছে।" };
  }
}

export async function updateMemberRoleAction(userId: string, newRole: Role) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN]);

    const oldUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!oldUser) return { success: false, error: "সদস্য পাওয়া যায়নি।" };

    if (oldUser.id === admin.id && newRole !== Role.SUPER_ADMIN) {
      return { success: false, error: "নিজের সুপার অ্যাডমিন পদ পরিবর্তন করা যাবে না।" };
    }

    await prisma.user.update({
      where: { id: userId },
      data: { role: newRole },
    });

    await logActivity({
      action: "UPDATE_USER_ROLE",
      entityType: "USER",
      entityId: userId,
      performedByUserId: admin.id,
      details: {
        memberName: oldUser.name,
        oldRole: oldUser.role,
        newRole,
        before: { "ভূমিকা / পদবি": oldUser.role },
        after: { "ভূমিকা / পদবি": newRole },
        summary: `${oldUser.name}-এর ভূমিকা ${oldUser.role} থেকে ${newRole}-এ পরিবর্তন করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    revalidatePath("/members");
    return { success: true };
  } catch (err: unknown) {
    console.error("Update member role error:", err);
    return { success: false, error: "ভূমিকা পরিবর্তন ব্যর্থ হয়েছে।" };
  }
}

export async function toggleMemberActiveAction(userId: string, isActive: boolean) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN]);

    if (userId === admin.id) {
      return { success: false, error: "নিজের অ্যাকাউন্ট স্থগিত করা যাবে না।" };
    }

    const member = await prisma.user.update({
      where: { id: userId },
      data: { isActive },
    });

    await logActivity({
      action: "TOGGLE_USER_ACTIVE",
      entityType: "USER",
      entityId: userId,
      performedByUserId: admin.id,
      details: {
        memberName: member.name,
        isActive,
        before: { "অ্যাকাউন্ট স্ট্যাটাস": !isActive ? "সক্রিয়" : "স্থগিত" },
        after: { "অ্যাকাউন্ট স্ট্যাটাস": isActive ? "সক্রিয়" : "স্থগিত" },
        summary: `${member.name}-এর অ্যাকাউন্ট ${isActive ? "সক্রিয়" : "স্থগিত"} করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    return { success: true };
  } catch (err: unknown) {
    console.error("Toggle member active error:", err);
    return { success: false, error: "সদস্য স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।" };
  }
}

export async function createOfflineMemberAction(formData: FormData) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN, Role.FUND_MANAGER]);

    const name = (formData.get("name") as string)?.trim();
    const userType = (formData.get("userType") as string)?.trim() || "BATCH_MEMBER";
    const isAnonymous = userType === "ANONYMOUS" || formData.get("isAnonymous") === "true";
    const initialFundId = (formData.get("initialFundId") as string)?.trim() || null;
    const initialCommitment = parseFloat(formData.get("initialCommitment") as string) || 0;
    const note = (formData.get("note") as string)?.trim() || null;

    if (!name) {
      return { success: false, error: isAnonymous ? "দাতার রেফারেন্স নাম আবশ্যক।" : "সদস্যের নাম আবশ্যক।" };
    }

    const prefix = isAnonymous ? "anon_" : "offline_";
    const pseudoPhone = `${prefix}${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`;
    const dummyHash = await hashPassword("Offline123!");

    const user = await prisma.user.create({
      data: {
        name,
        phone: pseudoPhone,
        passwordHash: dummyHash,
        batchYear: 2012,
        role: Role.MEMBER,
        userType: isAnonymous && userType === "BATCH_MEMBER" ? "ANONYMOUS" : userType,
        isActive: true,
        isClaimed: false,
        isAnonymous,
        bio: note,
        showPhoneInDirectory: false,
        showEmailInDirectory: false,
      },
    });

    if (initialFundId && initialCommitment > 0) {
      await prisma.fundCommitment.create({
        data: {
          fundId: initialFundId,
          userId: user.id,
          committedAmount: initialCommitment,
          startMonth: "অক্টোবর-২৬",
          status: "ACTIVE",
        },
      });
    }

    await logActivity({
      action: isAnonymous ? "CREATE_ANONYMOUS_DONOR" : "CREATE_OFFLINE_MEMBER",
      entityType: "USER",
      entityId: user.id,
      performedByUserId: admin.id,
      details: {
        name: user.name,
        userType: user.userType,
        isAnonymous,
        initialCommitment,
        summary: isAnonymous
          ? `নতুন গোপন/আনোনিমাস দাতা "${user.name}" তালিকায় যুক্ত করা হয়েছে।`
          : `নতুন অফলাইন সদস্য "${user.name}" তালিকায় যুক্ত করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    revalidatePath("/admin/ledger");
    revalidatePath("/admin/payments");
    revalidatePath("/members");
    revalidatePath("/");
    revalidatePath("/ledger/share", "layout");

    return {
      success: true,
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        userType: user.userType,
        isAnonymous: user.isAnonymous,
        isClaimed: user.isClaimed,
      },
    };
  } catch (err: unknown) {
    console.error("Create offline member error:", err);
    return { success: false, error: "অফলাইন সদস্য তৈরি করতে ব্যর্থ হয়েছে।" };
  }
}

export async function mergeMembersAction(sourceUserId: string, targetUserId: string) {
  try {
    const admin = await requireRole([Role.SUPER_ADMIN]);

    if (sourceUserId === targetUserId) {
      return { success: false, error: "একই অ্যাকাউন্ট নিজের সাথে মার্জ করা যাবে না।" };
    }

    const sourceUser = await prisma.user.findUnique({
      where: { id: sourceUserId },
      include: {
        commitments: true,
        contributions: true,
      },
    });

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        commitments: true,
        contributions: true,
      },
    });

    if (!sourceUser || !targetUser) {
      return { success: false, error: "উৎস বা গন্তব্য অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।" };
    }

    // 1. Reassign monthly contributions with deduplication per (fundId, monthYear)
    const affectedFundIds = new Set<string>();
    const obsoleteReceiptUrls: string[] = [];
    const targetContribMap = new Map(
      targetUser.contributions.map((tc) => [`${tc.fundId}|${tc.monthYear}`, tc])
    );

    for (const sc of sourceUser.contributions) {
      affectedFundIds.add(sc.fundId);
      const key = `${sc.fundId}|${sc.monthYear}`;
      const existingTc = targetContribMap.get(key);

      if (!existingTc) {
        const reassigned = await prisma.monthlyContribution.update({
          where: { id: sc.id },
          data: { userId: targetUserId },
        });
        targetContribMap.set(key, reassigned);
      } else {
        affectedFundIds.add(existingTc.fundId);
        if (sc.status === PaymentStatus.VERIFIED && existingTc.status !== PaymentStatus.VERIFIED) {
          const keptReceiptUrl = sc.receiptUrl || existingTc.receiptUrl;
          if (existingTc.receiptUrl && existingTc.receiptUrl !== keptReceiptUrl) {
            obsoleteReceiptUrls.push(existingTc.receiptUrl);
          }
          const updatedSc = await prisma.monthlyContribution.update({
            where: { id: sc.id },
            data: {
              userId: targetUserId,
              note: existingTc.note || sc.note,
              transactionId: existingTc.transactionId || sc.transactionId,
              receiptUrl: keptReceiptUrl,
            },
          });
          await prisma.monthlyContribution.delete({ where: { id: existingTc.id } });
          targetContribMap.set(key, updatedSc);
        } else {
          const keptReceiptUrl = existingTc.receiptUrl || sc.receiptUrl;
          if (sc.receiptUrl && sc.receiptUrl !== keptReceiptUrl) {
            obsoleteReceiptUrls.push(sc.receiptUrl);
          }
          if (
            (!existingTc.note && sc.note) ||
            (!existingTc.transactionId && sc.transactionId) ||
            (!existingTc.receiptUrl && sc.receiptUrl)
          ) {
            const updatedTc = await prisma.monthlyContribution.update({
              where: { id: existingTc.id },
              data: {
                note: existingTc.note || sc.note,
                transactionId: existingTc.transactionId || sc.transactionId,
                receiptUrl: keptReceiptUrl,
              },
            });
            targetContribMap.set(key, updatedTc);
          }
          await prisma.monthlyContribution.delete({ where: { id: sc.id } });
        }
      }
    }

    for (const fId of affectedFundIds) {
      const [verifiedAgg, expenseAgg] = await Promise.all([
        prisma.monthlyContribution.aggregate({
          where: { fundId: fId, status: PaymentStatus.VERIFIED },
          _sum: { amountPaid: true },
        }),
        prisma.fundExpense.aggregate({
          where: { fundId: fId },
          _sum: { amount: true },
        }),
      ]);
      const verifiedSum = Number(verifiedAgg._sum.amountPaid || 0);
      const expenseSum = Number(expenseAgg._sum.amount || 0);
      await prisma.fund.update({
        where: { id: fId },
        data: { currentBalance: verifiedSum - expenseSum },
      });
    }

    // 2. Handle commitments
    for (const sc of sourceUser.commitments) {
      const existingTc = targetUser.commitments.find((tc) => tc.fundId === sc.fundId);
      if (!existingTc) {
        await prisma.fundCommitment.update({
          where: { id: sc.id },
          data: { userId: targetUserId },
        });
      } else {
        const sourceAmt = Number(sc.committedAmount);
        const targetAmt = Number(existingTc.committedAmount);
        if (sourceAmt > targetAmt) {
          await prisma.fundCommitment.update({
            where: { id: existingTc.id },
            data: { committedAmount: sourceAmt },
          });
        }
        await prisma.fundCommitment.delete({ where: { id: sc.id } });
      }
    }

    // 3. Move forum posts if any
    await prisma.forumPost.updateMany({
      where: { authorId: sourceUserId },
      data: { authorId: targetUserId },
    });

    // 4. Delete the source (offline/placeholder) user
    await prisma.user.delete({
      where: { id: sourceUserId },
    });

    // Delete any unneeded orphaned media files belonging to the deleted source user
    const sourceUrls = [sourceUser.avatarUrl, sourceUser.thumbnailUrl, sourceUser.bannerUrl].filter(
      (u): u is string => typeof u === "string" && u.length > 0
    );
    const targetUrls = [targetUser.avatarUrl, targetUser.thumbnailUrl, targetUser.bannerUrl].filter(
      (u): u is string => typeof u === "string" && u.length > 0
    );
    const unneededUrls = [
      ...sourceUrls.filter((u) => !targetUrls.includes(u)),
      ...obsoleteReceiptUrls,
    ];
    if (unneededUrls.length > 0) {
      await deleteFromVercelBlob(unneededUrls);
    }

    // 5. Activity log
    await logActivity({
      action: "MERGE_USER_ACCOUNT",
      entityType: "USER",
      entityId: targetUserId,
      performedByUserId: admin.id,
      details: {
        sourceName: sourceUser.name,
        sourcePhone: sourceUser.phone,
        targetName: targetUser.name,
        targetPhone: targetUser.phone,
        contributionsMoved: sourceUser.contributions.length,
        summary: `অফলাইন সদস্য "${sourceUser.name}"-এর সকল চাঁদা ও রেকর্ড নিবন্ধিত সদস্য "${targetUser.name}" (${targetUser.phone})-এর সাথে সফলভাবে মার্জ করা হয়েছে।`,
      },
    });

    revalidatePath("/admin/members");
    revalidatePath("/admin/ledger");
    revalidatePath("/members");
    revalidatePath("/funds");

    return { success: true };
  } catch (err: unknown) {
    console.error("Merge members error:", err);
    return { success: false, error: "অ্যাকাউন্ট মার্জ করতে ব্যর্থ হয়েছে।" };
  }
}
