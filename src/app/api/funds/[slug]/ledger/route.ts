import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { generateFundLedgerPdfBuffer } from "@/lib/pdf-generator";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "লেজার ডাউনলোড করতে অনুগ্রহ করে লগইন করুন।" },
        { status: 401 }
      );
    }

    const { slug } = await params;
    const decodedSlug = decodeURIComponent(slug);

    const fund = await prisma.fund.findUnique({
      where: { slug: decodedSlug },
      select: { id: true, title: true, slug: true, updatedAt: true },
    });

    if (!fund) {
      return NextResponse.json(
        { error: "তহবিলটি পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const searchParams = req.nextUrl.searchParams;
    const format = searchParams.get("format");
    const isInline = searchParams.get("inline") === "true";

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dakhil2012-alia.vercel.app";
    const verificationUrl = `${baseUrl.replace(/\/+$/, "")}/funds/${fund.slug}/ledger`;

    const { buffer, filename, html } = await generateFundLedgerPdfBuffer({
      fundId: fund.id,
      fundTitle: fund.title,
      verificationUrl,
      fallbackUpdatedAt: fund.updatedAt,
    });

    if (format === "html") {
      return new NextResponse(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
        },
      });
    }

    const asciiFilename = `Ledger-${fund.slug.replace(/[^a-zA-Z0-9-]/g, "") || "fund"}.pdf`;
    const encodedFilename = encodeURIComponent(filename);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="${asciiFilename}"; filename*=UTF-8''${encodedFilename}`,
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (err: unknown) {
    console.error("Authenticated fund ledger download API error:", err);
    const message = err instanceof Error ? err.message : "PDF প্রস্তুত করতে সমস্যা হয়েছে।";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
