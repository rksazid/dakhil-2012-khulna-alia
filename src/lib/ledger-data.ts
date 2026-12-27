import prisma from "@/lib/prisma";
import { sortMonthYears } from "@/lib/months";
import { formatBengaliDateTime, toBengaliNumber } from "@/lib/utils";
import { PaymentStatus } from "@prisma/client";

export interface ReadOnlyLedgerMember {
  id: string;
  name: string;
  phone: string;
  classRoll?: string | null;
  studentGroup?: string | null;
  committedAmount?: number | null;
  contributions: Record<string, number>;
}

export interface ReadOnlyFundLedgerData {
  months: string[];
  members: ReadOnlyLedgerMember[];
  columnTotals: Record<string, number>;
  grandTotal: number;
  lastUpdatedAtFormatted: string;
  lastUpdatedByName: string;
}

export async function getReadOnlyFundLedgerData(
  fundId: string,
  fallbackUpdatedAt: Date = new Date()
): Promise<ReadOnlyFundLedgerData> {
  // 1. Fetch distinct months recorded with verified contributions
  const dbContributions = await prisma.monthlyContribution.findMany({
    where: { fundId, status: PaymentStatus.VERIFIED },
    select: { monthYear: true },
    distinct: ["monthYear"],
  });

  const baseMonths = [
    "অক্টোবর-২৬",
    "নভেম্বর-২৬",
    "ডিসেম্বর-২৬",
    "জানুয়ারি-২৭",
    "ফেব্রুয়ারি-২৭",
    "মার্চ-২৭",
  ];
  const allMonthsSet = new Set<string>([...baseMonths]);
  dbContributions.forEach((c) => {
    if (c.monthYear) allMonthsSet.add(c.monthYear);
  });
  const months = sortMonthYears(Array.from(allMonthsSet));

  // 2. Fetch all active members with commitments and verified contributions
  const members = await prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      phone: true,
      classRoll: true,
      studentGroup: true,
      isAnonymous: true,
      commitments: {
        where: { fundId },
        select: { committedAmount: true },
      },
      contributions: {
        where: { fundId, status: PaymentStatus.VERIFIED },
        select: { monthYear: true, amountPaid: true },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

  // Calculate column totals & mask anonymous donors
  const columnTotals: Record<string, number> = {};
  months.forEach((m: string) => {
    columnTotals[m] = 0;
  });

  let anonymousCounter = 0;
  const ledgerMembers: ReadOnlyLedgerMember[] = members.map((m) => {
    const contributionMap: Record<string, number> = {};
    m.contributions.forEach((c) => {
      const amt = Number(c.amountPaid);
      contributionMap[c.monthYear] = (contributionMap[c.monthYear] || 0) + amt;
      columnTotals[c.monthYear] = (columnTotals[c.monthYear] || 0) + amt;
    });

    const isAnon = m.isAnonymous;
    if (isAnon) anonymousCounter += 1;

    return {
      id: m.id,
      name: isAnon ? `গোপন দাতা #${toBengaliNumber(anonymousCounter)}` : m.name,
      phone: isAnon ? "" : m.phone,
      classRoll: isAnon ? null : m.classRoll,
      studentGroup: isAnon ? null : m.studentGroup,
      committedAmount: m.commitments[0]?.committedAmount
        ? Number(m.commitments[0].committedAmount)
        : null,
      contributions: contributionMap,
    };
  });

  const grandTotal = Object.values(columnTotals).reduce((a, b) => a + b, 0);

  // 3. Find latest update time and who updated it
  const [latestActivity, latestContribution] = await Promise.all([
    prisma.activityLog.findFirst({
      where: {
        fundId,
        entityType: {
          in: ["CONTRIBUTION", "MONTHLY_CONTRIBUTION", "PAYMENT", "COMMITMENT", "LEDGER"],
        },
      },
      orderBy: { timestamp: "desc" },
      include: { performedBy: { select: { name: true, role: true } } },
    }),
    prisma.monthlyContribution.findFirst({
      where: { fundId },
      orderBy: { updatedAt: "desc" },
      include: { verifiedBy: { select: { name: true, role: true } } },
    }),
  ]);

  let lastUpdatedAt = fallbackUpdatedAt;
  let lastUpdatedByName = "ফান্ড ম্যানেজমেন্ট টিম";

  if (latestActivity?.timestamp && latestActivity.timestamp > lastUpdatedAt) {
    lastUpdatedAt = latestActivity.timestamp;
    if (latestActivity.performedBy?.name) {
      lastUpdatedByName = latestActivity.performedBy.name;
    }
  } else if (latestContribution?.updatedAt && latestContribution.updatedAt > lastUpdatedAt) {
    lastUpdatedAt = latestContribution.updatedAt;
    if (latestContribution.verifiedBy?.name) {
      lastUpdatedByName = latestContribution.verifiedBy.name;
    }
  }

  return {
    months,
    members: ledgerMembers,
    columnTotals,
    grandTotal,
    lastUpdatedAtFormatted: formatBengaliDateTime(lastUpdatedAt),
    lastUpdatedByName,
  };
}
