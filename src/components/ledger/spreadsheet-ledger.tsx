"use client";

import { useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency, toBengaliNumber } from "@/lib/utils";
import { PaymentMethod, PaymentStatus } from "@prisma/client";
import {
  updateLedgerCellAction,
  getFundShareLinkAction,
  createOrRegenerateShareLinkAction,
  toggleShareLinkStatusAction,
  deleteShareLinkAction,
} from "@/actions/ledger-actions";
import { adminUpdateUserCommitmentAction } from "@/actions/fund-actions";
import { createOfflineMemberAction } from "@/actions/member-actions";
import {
  getNextMonthYear,
  sortMonthYears,
  BENGALI_MONTHS,
  formatMonthYear,
} from "@/lib/months";
import {
  Search,
  Download,
  Printer,
  CheckCircle2,
  Clock,
  Plus,
  Edit2,
  CalendarPlus,
  HeartHandshake,
  X,
  Loader2,
  Share2,
  Copy,
  Check,
  ExternalLink,
  Power,
  Trash2,
  Globe,
  RefreshCw,
  UserPlus,
  EyeOff,
} from "lucide-react";

export interface LedgerContribution {
  id: string;
  monthYear: string;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  transactionId?: string | null;
  note?: string | null;
}

export interface LedgerMember {
  id: string;
  name: string;
  phone: string;
  isClaimed?: boolean;
  isAnonymous?: boolean;
  userType?: string;
  avatarUrl?: string | null;
  thumbnailUrl?: string | null;
  committedAmount?: number | null;
  contributions: Record<string, LedgerContribution>;
}

export interface SpreadsheetLedgerProps {
  fundId: string;
  fundTitle: string;
  months: string[];
  members: LedgerMember[];
  canEdit: boolean;
}

export function SpreadsheetLedger({
  fundId,
  fundTitle,
  months,
  members,
  canEdit,
}: SpreadsheetLedgerProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [monthsList, setMonthsList] = useState<string[]>(months);
  const [membersList, setMembersList] = useState<LedgerMember[]>(members);
  const [isAddMonthModalOpen, setIsAddMonthModalOpen] = useState(false);
  const [customMonthIndex, setCustomMonthIndex] = useState<number>(0);
  const [customYear, setCustomYear] = useState<number>(2027);

  // Add Anonymous Donor States
  const [isAddAnonModalOpen, setIsAddAnonModalOpen] = useState(false);
  const [anonName, setAnonName] = useState("");
  const [anonCommitment, setAnonCommitment] = useState("");
  const [anonNote, setAnonNote] = useState("");
  const [anonFeedback, setAnonFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isAnonPending, startAnonTransition] = useTransition();

  // Commitment Edit States
  const [editingCommitmentMember, setEditingCommitmentMember] = useState<LedgerMember | null>(null);
  const [commitmentInput, setCommitmentInput] = useState<string>("500");
  const [commitmentFeedback, setCommitmentFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isCommitmentPending, startCommitmentTransition] = useTransition();

  // Share Link States
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareLinkData, setShareLinkData] = useState<{ id: string; token: string; isActive: boolean } | null>(null);
  const [isShareLoading, setIsShareLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSharePending, startShareTransition] = useTransition();

  const handleOpenShareModal = async () => {
    setIsShareModalOpen(true);
    setIsShareLoading(true);
    setShareFeedback(null);
    try {
      const res = await getFundShareLinkAction(fundId);
      if (res.success && res.shareLink) {
        setShareLinkData({
          id: res.shareLink.id,
          token: res.shareLink.token,
          isActive: res.shareLink.isActive,
        });
      } else {
        setShareLinkData(null);
      }
    } catch {
      setShareFeedback({ type: "error", message: "শেয়ার লিঙ্ক লোড করতে ব্যর্থ হয়েছে।" });
    } finally {
      setIsShareLoading(false);
    }
  };

  const handleCreateOrRegenerateLink = () => {
    setShareFeedback(null);
    startShareTransition(async () => {
      const res = await createOrRegenerateShareLinkAction(fundId);
      if (res.success && res.shareLink) {
        setShareLinkData({
          id: res.shareLink.id,
          token: res.shareLink.token,
          isActive: res.shareLink.isActive,
        });
        setShareFeedback({ type: "success", message: "নতুন পাবলিক শেয়ার লিঙ্ক সফলভাবে তৈরি করা হয়েছে!" });
      } else {
        setShareFeedback({ type: "error", message: res.error || "লিঙ্ক তৈরিতে সমস্যা হয়েছে।" });
      }
    });
  };

  const handleToggleShareStatus = (active: boolean) => {
    if (!shareLinkData) return;
    setShareFeedback(null);
    startShareTransition(async () => {
      const res = await toggleShareLinkStatusAction(shareLinkData.id, active);
      if (res.success && res.shareLink) {
        setShareLinkData((prev) => (prev ? { ...prev, isActive: active } : null));
        setShareFeedback({
          type: "success",
          message: active ? "লিঙ্কটি পুনরায় সক্রিয় করা হয়েছে।" : "লিঙ্কটি সাময়িকভাবে নিষ্ক্রিয় করা হয়েছে।",
        });
      } else {
        setShareFeedback({ type: "error", message: res.error || "স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।" });
      }
    });
  };

  const handleDeleteShareLink = () => {
    if (!shareLinkData) return;
    if (!confirm("আপনি কি নিশ্চিত যে এই শেয়ার লিঙ্কটি মুছে ফেলতে চান? লিঙ্ক মুছে ফেললে প্রকাশিত লিঙ্ক আর কাজ করবে না।")) return;
    setShareFeedback(null);
    startShareTransition(async () => {
      const res = await deleteShareLinkAction(shareLinkData.id);
      if (res.success) {
        setShareLinkData(null);
        setShareFeedback({ type: "success", message: "শেয়ার লিঙ্কটি সফলভাবে মুছে ফেলা হয়েছে।" });
      } else {
        setShareFeedback({ type: "error", message: res.error || "মুছে ফেলতে ব্যর্থ হয়েছে।" });
      }
    });
  };

  const handleCopyLink = () => {
    if (!shareLinkData) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const fullUrl = `${origin}/ledger/share/${shareLinkData.token}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // Sync if prop updates
  useEffect(() => {
    setMonthsList((prev) => {
      const merged = new Set([...prev, ...months]);
      return sortMonthYears(Array.from(merged));
    });
  }, [months]);

  useEffect(() => {
    setMembersList(members);
  }, [members]);

  const lastMonth = monthsList[monthsList.length - 1] || "মার্চ-২৭";
  const nextMonth = getNextMonthYear(lastMonth);

  const handleAddNextMonth = () => {
    if (!monthsList.includes(nextMonth)) {
      setMonthsList((prev) => [...prev, nextMonth]);
    }
  };

  const handleAddCustomMonth = (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = formatMonthYear(customMonthIndex, customYear);
    if (!monthsList.includes(formatted)) {
      setMonthsList((prev) => sortMonthYears([...prev, formatted]));
    }
    setIsAddMonthModalOpen(false);
  };

  const openCommitmentModal = (member: LedgerMember) => {
    if (!canEdit) return;
    setEditingCommitmentMember(member);
    setCommitmentInput(member.committedAmount ? String(member.committedAmount) : "0");
    setCommitmentFeedback(null);
  };

  const handleSaveCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommitmentMember) return;
    const amount = commitmentInput.trim() === "" ? 0 : parseFloat(commitmentInput);
    if (isNaN(amount) || amount < 0) {
      setCommitmentFeedback({ type: "error", message: "সঠিক টাকার পরিমাণ লিখুন।" });
      return;
    }

    startCommitmentTransition(async () => {
      const res = await adminUpdateUserCommitmentAction(fundId, editingCommitmentMember.id, amount);
      if (res.success) {
        setMembersList((prev) =>
          prev.map((m) =>
            m.id === editingCommitmentMember.id
              ? { ...m, committedAmount: amount > 0 ? amount : null }
              : m
          )
        );
        setEditingCommitmentMember(null);
      } else {
        setCommitmentFeedback({ type: "error", message: res.error || "আপডেট ব্যর্থ হয়েছে।" });
      }
    });
  };

  const handleCreateAnonymousDonor = (e: React.FormEvent) => {
    e.preventDefault();
    setAnonFeedback(null);
    const trimmedName = anonName.trim();
    if (!trimmedName) {
      setAnonFeedback({ type: "error", message: "গোপন দাতার জন্য একটি রেফারেন্স নাম লিখুন।" });
      return;
    }

    const formData = new FormData();
    formData.set("name", trimmedName);
    formData.set("userType", "ANONYMOUS");
    formData.set("isAnonymous", "true");
    formData.set("initialFundId", fundId);
    if (anonCommitment.trim()) {
      formData.set("initialCommitment", anonCommitment.trim());
    }
    if (anonNote.trim()) {
      formData.set("note", anonNote.trim());
    }

    startAnonTransition(async () => {
      const res = await createOfflineMemberAction(formData);
      if (res.success && res.user) {
        const parsedCommit = parseFloat(anonCommitment);
        setMembersList((prev) => [
          ...prev,
          {
            id: res.user.id,
            name: res.user.name,
            phone: res.user.phone,
            isClaimed: false,
            isAnonymous: true,
            userType: "ANONYMOUS",
            committedAmount: !isNaN(parsedCommit) && parsedCommit > 0 ? parsedCommit : null,
            contributions: {},
          },
        ]);
        setIsAddAnonModalOpen(false);
        setAnonName("");
        setAnonCommitment("");
        setAnonNote("");
        router.refresh();
      } else {
        setAnonFeedback({ type: "error", message: res.error || "গোপন দাতা যোগ করতে ব্যর্থ হয়েছে।" });
      }
    });
  };

  const [selectedCell, setSelectedCell] = useState<{
    member: LedgerMember;
    month: string;
    contribution?: LedgerContribution;
  } | null>(null);

  // Cell edit form states
  const [editAmount, setEditAmount] = useState<number>(500);
  const [editMethod, setEditMethod] = useState<PaymentMethod>(PaymentMethod.BKASH);
  const [editStatus, setEditStatus] = useState<PaymentStatus>(PaymentStatus.VERIFIED);
  const [isPending, startTransition] = useTransition();

  const filteredMembers = membersList.filter(
    (m) =>
      m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.phone.includes(searchQuery)
  );

  // Calculate Column Totals (Verified amounts only)
  const columnTotals: Record<string, number> = {};
  monthsList.forEach((m) => {
    columnTotals[m] = membersList.reduce((sum, member) => {
      const c = member.contributions[m];
      return c && c.status === PaymentStatus.VERIFIED ? sum + Number(c.amountPaid) : sum;
    }, 0);
  });

  const grandTotal = Object.values(columnTotals).reduce((a, b) => a + b, 0);

  const openCellModal = (member: LedgerMember, month: string) => {
    if (!canEdit) return;
    const existing = member.contributions[month];
    setSelectedCell({ member, month, contribution: existing });
    setEditAmount(existing ? Number(existing.amountPaid) : Number(member.committedAmount || 500));
    setEditMethod(existing ? existing.paymentMethod : PaymentMethod.BKASH);
    setEditStatus(existing ? existing.status : PaymentStatus.VERIFIED);
  };

  const handleSaveCell = () => {
    if (!selectedCell) return;
    startTransition(async () => {
      try {
        const res = await updateLedgerCellAction(
          fundId,
          selectedCell.member.id,
          selectedCell.month,
          editAmount,
          editStatus,
          editMethod
        );
        if (!res.success) {
          alert(res.error || "চাঁদা আপডেট ব্যর্থ হয়েছে।");
          return;
        }
        setSelectedCell(null);
      } catch {
        alert("চাঁদা আপডেট করতে সমস্যা হয়েছে।");
      }
    });
  };

  const handleExportCSV = () => {
    const headers = ["সদস্যের নাম", "মোবাইল নম্বর", "অঙ্গীকার", ...monthsList, "মোট পরিশোধিত"];
    const rows = filteredMembers.map((m) => {
      let totalMemberPaid = 0;
      const monthValues = monthsList.map((month) => {
        const c = m.contributions[month];
        if (c && c.status === PaymentStatus.VERIFIED) {
          totalMemberPaid += Number(c.amountPaid);
          return c.amountPaid;
        }
        return 0;
      });
      return [
        `"${m.name}"`,
        `"${m.phone}"`,
        m.committedAmount || 0,
        ...monthValues,
        totalMemberPaid,
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ledger-${fundTitle}-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Controls Header */}
      <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50 no-print">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="সদস্যের নাম বা ফোন দিয়ে খুঁজুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500 w-56 md:w-64"
            />
          </div>
          <span className="text-xs text-slate-500 bg-slate-200/70 px-2 py-1 rounded-md">
            মোট {toBengaliNumber(filteredMembers.length)} জন
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddNextMonth}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition shadow-2xs"
                title={`পরবর্তী মাস ${nextMonth} কলাম হিসেবে যুক্ত করুন`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>পরবর্তী মাস ({nextMonth})</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAddMonthModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition shadow-2xs"
                title="যেকোনো কাস্টম মাস নির্বাচন করুন"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-emerald-700" />
                <span>কাস্টম মাস...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnonFeedback(null);
                  setIsAddAnonModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-lg transition shadow-2xs"
                title="শুধুমাত্র লেজার ও অ্যাডমিন প্যানেলে প্রদর্শনের জন্য গোপন দাতা যোগ করুন"
              >
                <UserPlus className="w-3.5 h-3.5 text-amber-300" />
                <span>+ গোপন দাতা</span>
              </button>
            </div>
          )}
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            এক্সেল / CSV এক্সপোর্ট
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            প্রিন্ট ভিউ
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={handleOpenShareModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-teal-700 to-emerald-800 hover:from-teal-800 hover:to-emerald-900 rounded-lg transition shadow-2xs"
              title="পাবলিক শেয়ার লিঙ্ক পরিচালনা করুন ও পিডিএফ ভিউ শেয়ার করুন"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>শেয়ার লিঙ্ক</span>
            </button>
          )}
        </div>
      </div>

      {/* Spreadsheet 2D Table */}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-emerald-900 text-white font-medium border-b border-emerald-950">
              <th className="py-3 px-4 sticky left-0 z-20 bg-emerald-900 min-w-[200px] border-r border-emerald-800">
                সদস্যের নাম ও তথ্য
              </th>
              <th className="py-3 px-3 text-center min-w-[100px] border-r border-emerald-800">
                প্রতিশ্রুতি (মাসিক)
              </th>
              {monthsList.map((month) => (
                <th
                  key={month}
                  className="py-3 px-3 text-center min-w-[110px] border-r border-emerald-800 whitespace-nowrap"
                >
                  {month}
                </th>
              ))}
              {canEdit && (
                <th className="py-2 px-2 text-center min-w-[50px] border-r border-emerald-800/80 no-print">
                  <button
                    type="button"
                    onClick={handleAddNextMonth}
                    className="p-1 rounded bg-emerald-800/90 hover:bg-emerald-700 text-emerald-200 hover:text-white transition"
                    title={`পরবর্তী মাস কলাম যোগ করুন (${nextMonth})`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </th>
              )}
              <th className="py-3 px-4 text-right min-w-[120px] bg-emerald-950">
                মোট আদায়
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredMembers.map((member, idx) => {
              let memberTotal = 0;
              return (
                <tr
                  key={member.id}
                  className={idx % 2 === 0 ? "bg-white hover:bg-slate-50/80" : "bg-slate-50/40 hover:bg-slate-50"}
                >
                  {/* Sticky Member Column */}
                  <td className="py-2.5 px-4 sticky left-0 z-10 bg-inherit border-r border-slate-200">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-200">
                        {member.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-slate-900 truncate">{member.name}</p>
                          {member.isAnonymous || member.userType === "ANONYMOUS" ? (
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-bold bg-slate-900 text-amber-300 border border-slate-700 shrink-0 inline-flex items-center gap-0.5">
                              <EyeOff className="w-2.5 h-2.5" /> গোপন দাতা
                            </span>
                          ) : (member.isClaimed === false || member.phone.startsWith("offline_")) && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded font-bold bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                              অফলাইন
                            </span>
                          )}
                        </div>
                        {member.isAnonymous || member.userType === "ANONYMOUS" ? (
                          <span className="text-[10px] text-slate-500 font-sans">
                            আনোনিমাস • শুধুমাত্র লেজার ও অ্যাডমিন প্যানেলে দৃশ্যমান
                          </span>
                        ) : member.phone.startsWith("offline_") || member.phone.startsWith("anon_") ? (
                          <span className="text-[10px] text-amber-800 font-sans font-medium bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                            নম্বর যুক্ত নেই
                          </span>
                        ) : (
                          <p className="text-[11px] text-slate-500 font-mono">{member.phone}</p>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Monthly Commitment */}
                  <td
                    onClick={() => openCommitmentModal(member)}
                    className={`py-2.5 px-3 text-center border-r border-slate-100 ${
                      canEdit
                        ? "cursor-pointer hover:bg-emerald-50/70 transition group"
                        : "text-slate-700 font-medium"
                    }`}
                    title={canEdit ? "মাসিক ওয়াদা পরিবর্তন করতে ক্লিক করুন" : undefined}
                  >
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <span className="font-semibold text-slate-800">
                        {member.committedAmount ? formatCurrency(member.committedAmount) : "-"}
                      </span>
                      {canEdit && (
                        <Edit2 className="w-3 h-3 text-slate-300 group-hover:text-emerald-700 opacity-60 group-hover:opacity-100 transition" />
                      )}
                    </div>
                  </td>

                  {/* Dynamic Month Cells */}
                  {monthsList.map((month) => {
                    const c = member.contributions[month];
                    if (c && c.status === PaymentStatus.VERIFIED) {
                      memberTotal += Number(c.amountPaid);
                    }

                    return (
                      <td
                        key={month}
                        onClick={() => openCellModal(member, month)}
                        className={`py-2.5 px-2 text-center border-r border-slate-100 transition-colors ${
                          canEdit ? "cursor-pointer hover:bg-emerald-50/60" : ""
                        }`}
                      >
                        {c ? (
                          c.status === PaymentStatus.VERIFIED ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-2xs">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              {formatCurrency(c.amountPaid)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-100 text-amber-900 border border-amber-300">
                              <Clock className="w-3 h-3 text-amber-600" />
                              {formatCurrency(c.amountPaid)}
                            </span>
                          )
                        ) : canEdit ? (
                          <span className="inline-flex items-center gap-0.5 text-slate-300 hover:text-emerald-600 font-medium text-[11px]">
                            <Plus className="w-3 h-3" />
                            এন্ট্রি
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    );
                  })}

                  {canEdit && (
                    <td className="py-2 px-2 text-center border-r border-slate-100 bg-slate-50/30 no-print">
                      <span className="text-[10px] text-slate-300">-</span>
                    </td>
                  )}

                  {/* Member Total Paid */}
                  <td className="py-2.5 px-4 text-right font-bold text-slate-900 bg-slate-50/50">
                    {formatCurrency(memberTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {/* Summary Row */}
          <tfoot>
            <tr className="bg-slate-100 text-slate-900 font-bold border-t-2 border-slate-300">
              <td className="py-3 px-4 sticky left-0 z-10 bg-slate-100 border-r border-slate-300">
                মোট আদায় (মাসিক সংকলন)
              </td>
              <td className="py-3 px-3 text-center border-r border-slate-300">-</td>
              {monthsList.map((month) => (
                <td
                  key={month}
                  className="py-3 px-2 text-center border-r border-slate-300 text-emerald-800 font-bold"
                >
                  {formatCurrency(columnTotals[month] || 0)}
                </td>
              ))}
              {canEdit && (
                <td className="py-3 px-2 text-center border-r border-slate-300 no-print">
                  <span className="text-slate-400">-</span>
                </td>
              )}
              <td className="py-3 px-4 text-right text-emerald-900 font-extrabold bg-slate-200">
                {formatCurrency(grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Inline Fast Modal for Cell Edit */}
      {selectedCell && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                  <Edit2 className="w-4 h-4 text-emerald-700" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">চাঁদা এন্ট্রি ও হালনাগাদ</h4>
                  <p className="text-xs text-slate-500">
                    {selectedCell.member.name} • {selectedCell.month}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCell(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 py-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  টাকার পরিমাণ (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editAmount}
                  onChange={(e) => setEditAmount(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-semibold text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    পেমেন্ট মাধ্যম
                  </label>
                  <select
                    value={editMethod}
                    onChange={(e) => setEditMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value={PaymentMethod.BKASH}>bKash (বিকাশ)</option>
                    <option value={PaymentMethod.NAGAD}>Nagad (নগদ)</option>
                    <option value={PaymentMethod.ROCKET}>Rocket (রকেট)</option>
                    <option value={PaymentMethod.BANK}>Bank (ব্যাংক ট্রান্সফার)</option>
                    <option value={PaymentMethod.CASH}>Cash (নগদ গ্রহণ)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    স্ট্যাটাস
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PaymentStatus)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value={PaymentStatus.VERIFIED}>VERIFIED (যাচাইকৃত)</option>
                    <option value={PaymentStatus.PENDING}>PENDING (অপেক্ষমান)</option>
                    <option value={PaymentStatus.REJECTED}>REJECTED (বাতিল)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              {selectedCell.contribution?.id ? (
                <a
                  href={`/api/receipts/${selectedCell.contribution.id}`}
                  target="_blank"
                  download
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition"
                  title="এই সেলের ডিজিটাল রশিদ ডাউনলোড করুন"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>রশিদ (PDF)</span>
                </a>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCell(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSaveCell}
                  className="px-4 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition disabled:opacity-50"
                >
                  {isPending ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Custom Month Column */}
      {isAddMonthModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CalendarPlus className="w-5 h-5 text-emerald-700" />
                <h4 className="text-sm font-bold text-slate-900">লেজারে নতুন মাসের কলাম যোগ</h4>
              </div>
              <button
                onClick={() => setIsAddMonthModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-md"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomMonth} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  মাস নির্বাচন করুন
                </label>
                <select
                  value={customMonthIndex}
                  onChange={(e) => setCustomMonthIndex(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white"
                >
                  {BENGALI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  সাল (ইংরেজি বছর)
                </label>
                <select
                  value={customYear}
                  onChange={(e) => setCustomYear(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-white font-mono"
                >
                  {[2026, 2027, 2028, 2029, 2030].map((y) => (
                    <option key={y} value={y}>
                      {toBengaliNumber(y)} ({formatMonthYear(customMonthIndex, y)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900">
                লেজারে নতুন কলাম যুক্ত হবে: <strong className="font-bold text-emerald-950">{formatMonthYear(customMonthIndex, customYear)}</strong>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddMonthModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-xs"
                >
                  কলাম যুক্ত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal 3: Commitment / Pledge Edit Modal */}
      {editingCommitmentMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <HeartHandshake className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    মাসিক ওয়াদা / প্রতিশ্রুতি পরিবর্তন
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                    {editingCommitmentMember.name} • {fundTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingCommitmentMember(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {commitmentFeedback && (
              <div
                className={`p-2.5 rounded-xl text-xs font-semibold ${
                  commitmentFeedback.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {commitmentFeedback.message}
              </div>
            )}

            <form onSubmit={handleSaveCommitment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  প্রতি মাসে প্রতিশ্রুত টাকার পরিমাণ (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={commitmentInput}
                  onChange={(e) => setCommitmentInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-bold font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  placeholder="যেকোনো পরিমাণ (যেমন: 120, 500)"
                  autoFocus
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[0, 100, 200, 300, 500, 1000, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCommitmentInput(String(amt))}
                      className={`px-2 py-1 text-xs rounded-lg border transition font-mono ${
                        commitmentInput === String(amt)
                          ? "bg-emerald-600 text-white border-emerald-600 font-bold"
                          : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {amt === 0 ? "নির্ধারিত নেই (০)" : `৳${toBengaliNumber(amt)}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCommitmentMember(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isCommitmentPending}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isCommitmentPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal 4: Share Link Management Modal */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    পাবলিক স্প্রেডশিট শেয়ার লিঙ্ক
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    লগইন ছাড়া লেজার প্রদর্শন ও ৩-৪ মাসের খণ্ডভিত্তিক PDF ডাউনলোড
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Feedback alert */}
            {shareFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  shareFeedback.type === "success"
                    ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                    : "bg-red-50 text-red-900 border-red-300"
                }`}
              >
                {shareFeedback.message}
              </div>
            )}

            {isShareLoading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                <span>তথ্য লোড হচ্ছে...</span>
              </div>
            ) : shareLinkData ? (
              <div className="space-y-4">
                {/* Active / Inactive Status Pill */}
                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        shareLinkData.isActive ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {shareLinkData.isActive ? "লিঙ্কটি বর্তমানে সক্রিয়" : "লিঙ্কটি সাময়িকভাবে স্থগিত"}
                      </p>
                      <p className="text-[10.5px] text-slate-500">
                        {shareLinkData.isActive
                          ? "যে কেউ লিঙ্কে প্রবেশ করে লেজার দেখতে ও PDF নামাতে পারবে।"
                          : "লিঙ্কে প্রবেশ করলে সাময়িক স্থগিত বার্তা প্রদর্শিত হবে।"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleShareStatus(!shareLinkData.isActive)}
                    disabled={isSharePending}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      shareLinkData.isActive
                        ? "bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-300"
                        : "bg-emerald-700 text-white hover:bg-emerald-800"
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{shareLinkData.isActive ? "স্থগিত করুন" : "সক্রিয় করুন"}</span>
                  </button>
                </div>

                {/* The Shareable URL Input with Copy button */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    পাবলিক লিঙ্ক (সরাসরি ব্রাউজারে খোলার জন্য):
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${
                        typeof window !== "undefined" ? window.location.origin : ""
                      }/ledger/share/${shareLinkData.token}`}
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl text-slate-800 select-all"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition shrink-0 flex items-center gap-1 shadow-xs"
                      title="লিঙ্কটি ক্লিপবোর্ডে কপি করুন"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-amber-300" />
                          <span>কপি হয়েছে!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>কপি</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Secondary Actions */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <a
                      href={`/ledger/share/${shareLinkData.token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition border border-emerald-200"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>ভিউ প্রিভিউ দেখুন</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCreateOrRegenerateLink}
                      disabled={isSharePending}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                      title="নতুন টোকেন দিয়ে আগের লিঙ্ক পরিবর্তন করুন"
                    >
                      <RefreshCw className="w-3 h-3 text-slate-500" />
                      <span>নতুন লিঙ্ক জেনারেট</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleDeleteShareLink}
                    disabled={isSharePending}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl transition"
                    title="পাবলিক লিঙ্কটি সম্পূর্ণ মুছে ফেলুন"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>মুছে ফেলুন</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                  <Globe className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">
                    এখনো কোনো পাবলিক শেয়ার লিঙ্ক তৈরি করা হয়নি
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    একটি সুরক্ষিত শেয়ার লিঙ্ক তৈরি করে আপনি যেকোনো ব্যাচমেট বা শুভাকাঙ্ক্ষীকে লগইন ছাড়াই লাইভ স্প্রেডশিট লেজার দেখার সুযোগ দিতে পারেন।
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-left text-[11px] text-slate-600 space-y-1.5 max-w-sm mx-auto">
                  <p className="flex items-center gap-1.5 text-emerald-800 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> লেজার ভিউতে যা দেখা যাবে:
                  </p>
                  <p>• সর্বশেষ কবে এবং কে লেজারটি আপডেট করেছেন তার নাম ও তারিখ</p>
                  <p>• ৩-৪ মাস করে সুনির্দিষ্ট খণ্ডে ভাগ করা প্রিন্ট ও নিখুঁত PDF ভিউ</p>
                  <p>• আপনি চাইলে যেকোনো সময় লিঙ্কটি নিষ্ক্রিয় বা মুছে ফেলতে পারবেন</p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateOrRegenerateLink}
                  disabled={isSharePending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition shadow-md disabled:opacity-50"
                >
                  {isSharePending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>পাবলিক শেয়ার লিঙ্ক তৈরি করুন</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 5: Quick Add Anonymous Donor Modal */}
      {isAddAnonModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center">
                  <EyeOff className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    নতুন গোপন দাতা (Anonymous) যোগ করুন
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    শুধুমাত্র অ্যাডমিন প্যানেল ও লেজারে থাকবে (পাবলিক ডিরেক্টরিতে দেখাবে না)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddAnonModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {anonFeedback && (
              <div className="p-2.5 rounded-xl bg-red-50 text-red-800 border border-red-200 text-xs font-semibold">
                {anonFeedback.message}
              </div>
            )}

            <form onSubmit={handleCreateAnonymousDonor} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  অভ্যন্তরীণ রেফারেন্স নাম *
                </label>
                <input
                  type="text"
                  required
                  value={anonName}
                  onChange={(e) => setAnonName(e.target.value)}
                  placeholder="যেমন: গোপন দাতা ক / পরিচিত শুভাকাঙ্ক্ষী (শুধু অ্যাডমিন দেখবে)"
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  শেয়ারকৃত পাবলিক লেজারে এই নাম গোপন রেখে &quot;গোপন দাতা #১&quot; হিসেবে দেখানো হবে।
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  মাসিক ওয়াদা (ঐচ্ছিক - ফিক্সড না থাকলে খালি রাখুন)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={anonCommitment}
                  onChange={(e) => setAnonCommitment(e.target.value)}
                  placeholder="খালি রাখলে কোনো নির্ধারিত ওয়াদা থাকবে না"
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={anonNote}
                  onChange={(e) => setAnonNote(e.target.value)}
                  placeholder="যেকোনো অভ্যন্তরীণ নোট"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddAnonModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isAnonPending}
                  className="px-4 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isAnonPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>গোপন দাতা যোগ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
