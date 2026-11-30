"use client";

import { Check, Link2, Send, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

function absolute(path: string) {
  return typeof window === "undefined" ? path : new URL(path, window.location.origin).toString();
}

/** Share buttons tuned for India: WhatsApp first, then the device share sheet, X, Telegram and copy. */
export function ShareBar({ path, text, compact = false }: { path: string; text: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare("share" in navigator), []);
  const link = () => absolute(path);
  const open = (url: string) => window.open(url, "_blank", "noopener,noreferrer");
  async function native() {
    try { await navigator.share({ title: "Trust Meet", text, url: link() }); } catch { /* Dismissed. */ }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { window.prompt("Copy this link", link()); }
  }
  return <div className={"share-bar" + (compact ? " share-compact" : "")} aria-label="Share">
    <button type="button" className="share-whatsapp" aria-label="Share on WhatsApp" onClick={() => open(`https://wa.me/?text=${encodeURIComponent(text + " " + link())}`)}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
      {!compact && "WhatsApp"}</button>
    {canShare && <button type="button" aria-label="Share" onClick={native}><Share2 size={16} />{!compact && "Share"}</button>}
    <button type="button" aria-label="Share on X" onClick={() => open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`)}>
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7 8 10.3h-6.2l-4.9-6.3L5.4 21H2.3l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z"/></svg>
      {!compact && "X"}</button>
    <button type="button" aria-label="Share on Telegram" onClick={() => open(`https://t.me/share/url?url=${encodeURIComponent(link())}&text=${encodeURIComponent(text)}`)}>
      <Send size={15} />{!compact && "Telegram"}</button>
    <button type="button" aria-label="Copy link" onClick={copy}>{copied ? <Check size={16} /> : <Link2 size={16} />}{!compact && (copied ? "Copied" : "Copy link")}</button>
  </div>;
}
