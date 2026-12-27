import { notFound } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getReadOnlyFundLedgerData } from "@/lib/ledger-data";
import { SharedLedgerViewClient } from "@/components/ledger/shared-ledger-view-client";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

interface SharedLedgerPageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({
  params,
}: SharedLedgerPageProps): Promise<Metadata> {
  const { token } = await params;
  const link = await prisma.ledgerShareLink.findUnique({
    where: { token },
    include: { fund: { select: { title: true } } },
  });

  const title = link?.fund?.title
    ? `${link.fund.title} • অফিসিয়াল স্প্রেডশিট লেজার`
    : "অফিসিয়াল স্প্রেডশিট লেজার • দাখিল ২০১২ ব্যাচ খুলনা আলিয়া";

  return {
    title: `${title} | দাখিল ২০১২ ব্যাচ খুলনা আলিয়া`,
    description: "দাখিল ২০১২ ব্যাচ খুলনা আলিয়া মাদ্রাসার কেন্দ্রীয় স্বচ্ছ মাসিক চাঁদা ও অনুদান লেজার বিবরণী।",
  };
}

export default async function SharedLedgerPage({ params }: SharedLedgerPageProps) {
  const { token } = await params;
  const session = await getSession();

  const shareLink = await prisma.ledgerShareLink.findUnique({
    where: { token },
    include: {
      fund: true,
    },
  });

  if (!shareLink || !shareLink.fund) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar session={session} />
        <main className="flex-1 max-w-xl mx-auto px-4 py-20 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-2">
            শেয়ার লিঙ্কটি পাওয়া যায়নি
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
            এই লেজার লিঙ্কটি বৈধ নয় অথবা অ্যাডমিন কর্তৃক স্থায়ীভাবে মুছে ফেলা হয়েছে।
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold hover:bg-emerald-900 transition"
          >
            <ArrowLeft className="w-4 h-4" /> মূল হোমপেজে ফিরে যান
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  if (!shareLink.isActive) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar session={session} />
        <main className="flex-1 max-w-xl mx-auto px-4 py-20 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-3xl bg-slate-200 text-slate-700 flex items-center justify-center mb-4">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-2">
            শেয়ার লিঙ্কটি সাময়িকভাবে স্থগিত
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
            এই লেজারের পাবলিক লিঙ্কটি তহবিল অ্যাডমিন বা কমিটির সিদ্ধান্ত মোতাবেক সাময়িকভাবে নিষ্ক্রিয় রাখা হয়েছে।
          </p>
          <Link
            href="/funds"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold hover:bg-emerald-900 transition"
          >
            <ArrowLeft className="w-4 h-4" /> তহবিলসমূহ দেখুন
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const fund = shareLink.fund;
  const ledgerData = await getReadOnlyFundLedgerData(fund.id, shareLink.updatedAt);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 selection:bg-emerald-200">
      <Navbar session={session} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        <SharedLedgerViewClient
          token={token}
          fundTitle={fund.title}
          months={ledgerData.months}
          members={ledgerData.members}
          columnTotals={ledgerData.columnTotals}
          grandTotal={ledgerData.grandTotal}
          lastUpdatedAtFormatted={ledgerData.lastUpdatedAtFormatted}
          lastUpdatedByName={ledgerData.lastUpdatedByName}
        />
      </main>

      <Footer />
    </div>
  );
}
