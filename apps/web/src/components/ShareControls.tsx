'use client';

import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';

export function ShareControls({ title, slug }: { title: string; slug: string }) {
  const [copied, setCopied] = useState(false);

  const getUrl = () => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/watch/${slug}`;
    }
    return `/watch/${slug}`;
  };

  const handleCopy = async () => {
    const url = getUrl();
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title, url: getUrl() }).catch(() => {});
    } else {
      await handleCopy();
    }
  };

  const encodedUrl = encodeURIComponent(getUrl());
  const encodedTitle = encodeURIComponent(title);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied' : 'Copy link'}
      </button>

      <a
        href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
      >
        WhatsApp
      </a>

      <a
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
      >
        Facebook
      </a>

      <a
        href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#222733]"
      >
        X
      </a>

      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex sm:hidden items-center gap-1.5 rounded-full border border-white/10 bg-[#181c24] px-3 py-1.5 text-xs font-medium text-zinc-200"
      >
        <Share2 className="h-3.5 w-3.5" />
        Share
      </button>
    </div>
  );
}
