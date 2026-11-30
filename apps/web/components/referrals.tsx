"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@conviya/ui";
import { Gift, ShieldCheck, Users, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { ApiError, api, errorMessage, useAccount } from "@/lib/client";
import { REFERRAL_KEY, referral } from "@/lib/communities";
import { ShareBar } from "./share";

function remember(code: string) {
  try { window.localStorage.setItem(REFERRAL_KEY, code); } catch { /* Private mode: the invite is simply not applied. */ }
}

export function InviteLanding({ code }: { code: string }) {
  const account = useAccount();
  useEffect(() => remember(code), [code]);
  return <section className="invite-hero">
    <span className="coming-badge"><Gift size={13} /> You're invited</span>
    <h1>Your friend wants you on Trust Meet</h1>
    <p className="experts-lead">Meet new people over video, voice and text, and join communities of people who like what you like.
      Join free and confirm you are 18+, and you <strong>both get a free day</strong> of premium matching.</p>
    <div className="experts-cta-row">
      {account.data ? <Link className="button button-primary" href="/communities">Explore communities</Link>
        : <><Link className="button button-primary" href="/account/register?next=/communities">Join free</Link>
          <Link className="button button-ghost" href="/account/login?next=/communities">I already have an account</Link></>}
    </div>
    {account.data && <p className="experts-note">Invites apply to accounts created in the last 7 days.</p>}
    <ul className="start-proof invite-proof" aria-label="Highlights">
      <li><Zap size={14} /> Instant matches</li><li><Users size={14} /> Communities and live lounges</li>
      <li><ShieldCheck size={14} /> 18+ and moderated</li>
    </ul>
  </section>;
}

/** Applies a saved invite code once the visitor has an account. Mounted once in the app shell. */
export function ReferralClaimer() {
  const account = useAccount();
  const client = useQueryClient();
  const tried = useRef(false);
  useEffect(() => {
    if (!account.data || tried.current) return;
    let code: string | null = null;
    try { code = window.localStorage.getItem(REFERRAL_KEY); } catch { return; }
    if (!code) return;
    tried.current = true;
    api("/referrals/claim", z.object({ claimed: z.boolean(), rewarded: z.boolean() }), { code })
      .then(() => client.invalidateQueries({ queryKey: ["account"] }))
      .catch(error => { if (!(error instanceof ApiError) || error.status >= 500 || error.status === 429) tried.current = false; })
      .finally(() => {
        // Keep the code only when the failure was temporary.
        if (tried.current) try { window.localStorage.removeItem(REFERRAL_KEY); } catch { /* Ignore. */ }
      });
  }, [account.data, client]);
  return null;
}

export function InvitePanel() {
  const stats = useQuery({ queryKey: ["referrals"], queryFn: ({ signal }) => api("/referrals", referral, undefined, signal) });
  if (stats.isError) return <Notice error>{errorMessage(stats.error)}</Notice>;
  if (!stats.data) return <Notice>Loading your invite link…</Notice>;
  const { path, invited, rewarded, cap } = stats.data;
  return <div className="invite-panel">
    <div className="invite-head"><Gift size={22} /><div><strong>Give a day, get a day</strong>
      <small>When a friend joins with your link and confirms they are 18+, you both get a free day of premium matching. Up to {cap} days.</small></div></div>
    <code className="invite-link">{typeof window === "undefined" ? path : new URL(path, window.location.origin).host + path}</code>
    <ShareBar path={path} text="Join me on Trust Meet: random video chat and communities of like-minded people. We both get a free premium day:" />
    <div className="invite-stats"><span><strong>{invited}</strong> joined</span><span><strong>{rewarded}</strong> {rewarded === 1 ? "day" : "days"} earned</span></div>
  </div>;
}
