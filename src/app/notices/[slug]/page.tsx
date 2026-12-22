import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { formatBengaliDate } from "@/lib/utils";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { NoticeShareButton } from "@/components/notices/notice-share-button";
import { ArrowLeft, Calendar, Pin, User, Bell, ArrowRight } from "lucide-react";
import { Role } from "@prisma/client";

interface NoticeDetailPageProps {
  params: Promise<{ slug: string }>;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/[#*_>`~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function getCategoryMeta(category: string) {
  if (category === "URGENT") {
    return { label: "জরুরি নোটিশ", className: "bg-red-100 text-red-800 border border-red-200" };
  }
  if (category === "MEETING") {
    return { label: "সভা আহ্বান", className: "bg-amber-100 text-amber-800 border border-amber-200" };
  }
  if (category === "FUND") {
    return { label: "তহবিল সংক্রান্ত", className: "bg-emerald-100 text-emerald-800 border border-emerald-200" };
  }
  return { label: "সাধারণ বার্তা", className: "bg-slate-100 text-slate-800 border border-slate-200" };
}

export async function generateMetadata({
  params,
}: NoticeDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const [notice, heroBannerSetting] = await Promise.all([
    prisma.notice.findUnique({
      where: { slug: decodedSlug },
      select: {
        title: true,
        slug: true,
        content: true,
        isPublished: true,
        createdAt: true,
      },
    }),
    prisma.siteSetting.findUnique({
      where: { key: "hero_banner_image" },
    }),
  ]);

  if (!notice || !notice.isPublished) {
    return {
      title: "নোটিশ পাওয়া যায়নি | দাখিল ২০১২ ব্যাচ",
    };
  }

  const plainContent = stripMarkdown(notice.content);
  const description =
    plainContent.length > 160 ? `${plainContent.slice(0, 157)}...` : plainContent;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dakhil2012-alia.vercel.app";
  const pageUrl = `${baseUrl.replace(/\/+$/, "")}/notices/${notice.slug}`;
  const bannerImage = heroBannerSetting?.value || "/og-banner.jpg";

  return {
    title: `${notice.title} | দাখিল ২০১২ ব্যাচ`,
    description,
    openGraph: {
      title: notice.title,
      description,
      url: pageUrl,
      siteName: "দাখিল ২০১২ ব্যাচ খুলনা আলিয়া",
      type: "article",
      locale: "bn_BD",
      publishedTime: notice.createdAt.toISOString(),
      images: [
        {
          url: bannerImage,
          width: 1200,
          height: 630,
          alt: notice.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: notice.title,
      description,
      images: [bannerImage],
    },
  };
}

export default async function NoticeDetailPage({ params }: NoticeDetailPageProps) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const session = await getSession();

  const notice = await prisma.notice.findUnique({
    where: { slug: decodedSlug },
    include: {
      author: { select: { name: true, role: true } },
    },
  });

  const canPreviewDraft =
    session?.role === Role.SUPER_ADMIN || session?.role === Role.FUND_MANAGER;

  if (!notice || (!notice.isPublished && !canPreviewDraft)) {
    notFound();
  }

  const otherNotices = await prisma.notice.findMany({
    where: {
      isPublished: true,
      id: { not: notice.id },
    },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 3,
    select: {
      id: true,
      title: true,
      slug: true,
      category: true,
      createdAt: true,
    },
  });

  const categoryMeta = getCategoryMeta(notice.category);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dakhil2012-alia.vercel.app";
  const fullNoticeUrl = `${baseUrl.replace(/\/+$/, "")}/notices/${notice.slug}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${notice.title}\n${fullNoticeUrl}`)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullNoticeUrl)}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar session={session} />

      <div className="bg-emerald-900 text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-emerald-950">
        <div className="max-w-4xl mx-auto space-y-4">
          <Link
            href="/notices"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-200 hover:text-white transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>সকল নোটিশ ও বিজ্ঞপ্তি</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-800 text-[11px] text-amber-300 font-semibold border border-emerald-700">
              <Bell className="w-3 h-3" />
              <span>অফিসিয়াল নোটিশ</span>
            </span>
            {notice.isPinned && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                <Pin className="w-3 h-3 fill-slate-950" />
                <span>পিন করা</span>
              </span>
            )}
            {!notice.isPublished && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500 text-white">
                ড্রাফট প্রিভিউ
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
            {notice.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-emerald-100/90">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              <span>{formatBengaliDate(notice.createdAt)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-amber-300" />
              <span>প্রকাশক: {notice.author?.name || "কমিটি"}</span>
            </span>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full space-y-8">
        <article className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${categoryMeta.className}`}>
              {categoryMeta.label}
            </span>

            <NoticeShareButton slug={notice.slug} title={notice.title} />
          </div>

          <MarkdownContent content={notice.content} className="text-sm sm:text-base leading-relaxed" />

          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-500">
              এই নোটিশটি সবার সাথে সরাসরি শেয়ার করুন:
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                WhatsApp-এ শেয়ার
              </a>
              <a
                href={facebookShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 transition"
              >
                Facebook-এ শেয়ার
              </a>
            </div>
          </div>
        </article>

        {otherNotices.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                অন্যান্য সাম্প্রতিক নোটিশ
              </h2>
              <Link
                href="/notices"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                সব নোটিশ দেখুন <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {otherNotices.map((item) => {
                const meta = getCategoryMeta(item.category);
                return (
                  <Link
                    key={item.id}
                    href={`/notices/${item.slug}`}
                    className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-emerald-300 hover:shadow-sm transition flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${meta.className}`}>
                          {meta.label}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {formatBengaliDate(item.createdAt)}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                      পড়ুন <ArrowRight className="w-3 h-3" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
