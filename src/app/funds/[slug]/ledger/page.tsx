import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { getSession, getCurrentUser, canManageFund } from "@/lib/auth";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getReadOnlyFundLedgerData } from "@/lib/ledger-data";
import { SharedLedgerViewClient } from "@/components/ledger/shared-ledger-view-client";
import { ArrowLeft, Pencil } from "lucide-react";

interface FundLedgerPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: FundLedgerPageProps): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const fund = await prisma.fund.findUnique({
    where: { slug: decodedSlug },
    select: { title: true },
  });

  const title = fund?.title
    ? `${fund.title} • সম্পূর্ণ লেজার (রিড-অনলি)`
    : "সম্পূর্ণ লেজার • দাখিল ২০১২ ব্যাচ খুলনা আলিয়া";

  return {
    title: `${title} | দাখিল ২০১২ ব্যাচ খুলনা আলিয়া`,
    description:
      "নিবন্ধিত সদস্যদের জন্য তহবিলের মাসিক চাঁদা ও প্রতিশ্রুতির সম্পূর্ণ রিড-অনলি স্প্রেডশিট লেজার ভিউ।",
  };
}

export default async function FundReadOnlyLedgerPage({
  params,
}: FundLedgerPageProps) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const session = await getSession();

  const fund = await prisma.fund.findUnique({
    where: { slug: decodedSlug },
    select: {
      id: true,
      title: true,
      slug: true,
      updatedAt: true,
    },
  });

  if (!fund) {
    notFound();
  }

  const [ledgerData, canEdit] = await Promise.all([
    getReadOnlyFundLedgerData(fund.id, fund.updatedAt),
    canManageFund(currentUser.id, fund.id),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 selection:bg-emerald-200">
      <Navbar session={session} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-5">
        {/* Navigation Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <Link
            href={`/funds/${fund.slug}`}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:text-emerald-900 bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{fund.title} পেইজে ফিরে যান</span>
          </Link>

          {canEdit && (
            <Link
              href={`/admin/ledger?fundId=${fund.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 px-3.5 py-2 rounded-xl border border-amber-300 transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>অ্যাডমিন এডিট মোডে খুলুন</span>
            </Link>
          )}
        </div>

        <SharedLedgerViewClient
          fundTitle={fund.title}
          months={ledgerData.months}
          members={ledgerData.members}
          columnTotals={ledgerData.columnTotals}
          grandTotal={ledgerData.grandTotal}
          lastUpdatedAtFormatted={ledgerData.lastUpdatedAtFormatted}
          lastUpdatedByName={ledgerData.lastUpdatedByName}
          downloadEndpoint={`/api/funds/${fund.slug}/ledger`}
          badgeLabel="নিবন্ধিত সদস্যদের জন্য রিড-অনলি লেজার"
          descriptionText="তহবিলের স্বচ্ছতা নিশ্চিতকরণে সকল নিবন্ধিত সদস্য এখানে প্রতি মাসের চাঁদা, ওয়াদা ও সর্বমোট আদায়ের পূর্ণাঙ্গ তালিকা রিড-অনলি মোডে দেখতে ও PDF ডাউনলোড করতে পারবেন।"
        />
      </main>

      <Footer />
    </div>
  );
}
