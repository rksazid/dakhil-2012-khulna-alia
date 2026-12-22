"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";

interface NoticeShareButtonProps {
  slug: string;
  title: string;
  compact?: boolean;
}

export function NoticeShareButton({
  slug,
  title,
  compact = false,
}: NoticeShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const getShareUrl = () => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/notices/${slug}`;
    }
    return `https://dakhil2012-alia.vercel.app/notices/${slug}`;
  };

  const handleCopy = async () => {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    const url = getShareUrl();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopy();
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
          copied
            ? "bg-emerald-50 text-emerald-800 border-emerald-300"
            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200"
        }`}
        title="এই নোটিশের আলাদা লিঙ্ক কপি করুন"
      >
        {copied ? (
          <>
            <Check className="w-3 h-3 text-emerald-700" />
            <span>কপি হয়েছে</span>
          </>
        ) : (
          <>
            <Copy className="w-3 h-3" />
            <span>লিঙ্ক কপি</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
          copied
            ? "bg-emerald-700 text-white border-emerald-700"
            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
        }`}
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5" />
            <span>লিঙ্ক কপি হয়েছে</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span>লিঙ্ক কপি করুন</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white transition shadow-xs"
      >
        <Share2 className="w-3.5 h-3.5" />
        <span>শেয়ার করুন</span>
      </button>
    </div>
  );
}
