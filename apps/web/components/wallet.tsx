"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { passOrder, wallet, walletBalance } from "@conviya/contracts";
import { Notice } from "@conviya/ui";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Lock, Wallet as WalletIcon } from "lucide-react";
import Link from "next/link";
import Script from "next/script";
import { useState } from "react";
import { api, errorMessage, useAccount } from "@/lib/client";
import { site } from "@/lib/site";
import { AgeCheck } from "./age-check";
import { track, trackPurchase } from "./tracking";

type RazorpayPayment = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayWindow = { open(): void; on(event: string, handler: () => void): void };

export const inr = (value: number) =>
  "₹" + value.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });

export function useWallet(enabled = true) {
  return useQuery({ queryKey: ["wallet"], enabled, queryFn: ({ signal }) => api("/wallet", wallet, undefined, signal) });
}

/** Buttons that add money to the wallet through Razorpay Checkout. */
export function TopUp({ suggest, onDone }: { suggest?: number; onDone?: () => void }) {
  const account = useAccount();
  const client = useQueryClient();
  const state = useWallet(!!account.data);
  const [ready, setReady] = useState(false);
  const add = useMutation({
    mutationFn: async (amount: number) => {
      const order = await api("/wallet/topup", passOrder, { amount_inr: amount });
      track("InitiateCheckout", { value: amount, currency: "INR", content_name: "Wallet top-up" });
      const Razorpay = (window as unknown as { Razorpay?: new (options: Record<string, unknown>) => RazorpayWindow }).Razorpay;
      if (!Razorpay) throw new Error("The payment window could not load. Disable blockers and try again.");
      const proof = await new Promise<RazorpayPayment | null>(resolve => {
        const checkout = new Razorpay({
          key: order.key_id, order_id: order.order_id, amount: order.amount, currency: order.currency,
          name: site.name, description: `Wallet top-up ${inr(amount)}`, theme: { color: "#0f6e6e" },
          prefill: { email: account.data?.email, name: account.data?.display_name },
          handler: resolve, modal: { ondismiss: () => resolve(null) },
        });
        checkout.on("payment.failed", () => resolve(null));
        checkout.open();
      });
      if (!proof) return null;
      const result = await api("/wallet/topup/verify", walletBalance, proof);
      trackPurchase(proof.razorpay_payment_id, amount, "Wallet top-up");
      return result;
    },
    onSuccess: result => { if (result) onDone?.(); },
    onSettled: () => client.invalidateQueries({ queryKey: ["wallet"] }),
  });
  if (!account.data) return <p className="pass-note"><Link href="/account/login?next=/wallet">Sign in</Link> to add money.</p>;
  if (!account.data.eligible) return <div className="pass-age"><p>Confirm you are 18+ to add money.</p><AgeCheck /></div>;
  if (!state.data) return state.isError ? <Notice error>{errorMessage(state.error)}</Notice> : null;
  if (!state.data.topups_enabled) return <Notice>Wallet top-ups open soon.</Notice>;
  const amounts = state.data.amounts_inr;
  const best = suggest === undefined ? undefined : amounts.find(amount => amount >= suggest) ?? amounts[amounts.length - 1];
  return <>
    <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" onReady={() => setReady(true)} />
    <div className="topup-grid" role="group" aria-label="Amount to add">
      {amounts.map(amount => <button key={amount} type="button" className={"topup-card" + (amount === best ? " topup-best" : "")}
        disabled={!ready || add.isPending} onClick={() => add.mutate(amount)}>
        {amount === best && <span className="pass-best">SUGGESTED</span>}
        <strong>{inr(amount)}</strong>
      </button>)}
    </div>
    <p className="premium-foot"><Lock size={13} /> Paid securely through Razorpay: UPI, cards, net banking and wallets.</p>
    {add.isPending && <Notice>Opening secure checkout…</Notice>}
    {add.isError && <Notice error>{errorMessage(add.error)}</Notice>}
    {add.data && <Notice>Added. Your balance is now {inr(add.data.balance_inr)}.</Notice>}
  </>;
}

const kinds = { topup: "Top-up", call: "Expert call", credit: "Credit from Trust Meet", debit: "Refund to your bank" } as const;

export function WalletPage() {
  const account = useAccount();
  const state = useWallet(!!account.data);
  if (account.isPending) return <Notice>Loading…</Notice>;
  if (!account.data) return <section className="content-panel connect-panel">
    <h1>Wallet</h1><p>Sign in to see your balance and add money for Expert Sessions.</p>
    <div className="action-row"><Link className="button button-primary" href="/account/login?next=/wallet">Sign in</Link>
      <Link className="button button-outline" href="/account/register?next=/wallet">Create a free account</Link></div>
  </section>;
  return <section className="content-panel connect-panel wallet-page">
    <Link className="back-link" href="/experts"><ArrowLeft size={16} /> Expert Sessions</Link>
    <div className="wallet-head">
      <span className="wallet-icon"><WalletIcon size={22} /></span>
      <div><p className="eyebrow">Your balance</p><strong className="wallet-balance" data-testid="wallet-balance">{state.data ? inr(state.data.balance_inr) : "…"}</strong></div>
    </div>
    <p>Your balance pays for Expert Sessions by the minute. It does not expire, and you only pay for minutes you talk.</p>
    <h2>Add money</h2>
    <TopUp />
    <h2>History</h2>
    {state.isError && <Notice error>{errorMessage(state.error)}</Notice>}
    {state.data && (state.data.entries.length ? <ul className="wallet-history">
      {state.data.entries.map((entry, index) => <li key={index}>
        <span className={"wallet-kind " + (entry.amount_inr >= 0 ? "wallet-in" : "wallet-out")} aria-hidden="true">
          {entry.amount_inr >= 0 ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span>
        <span><strong>{entry.note || kinds[entry.kind]}</strong>
          <small>{kinds[entry.kind]} · {new Date(entry.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small></span>
        <span className={entry.amount_inr >= 0 ? "wallet-in" : "wallet-out"}>{entry.amount_inr >= 0 ? "+" : "−"}{inr(Math.abs(entry.amount_inr))}</span>
      </li>)}
    </ul> : <p className="muted">Nothing yet. Add money to call an expert.</p>)}
    <p className="pass-note">Unused balance can be refunded to your original payment method: write to us from the <Link href="/contact">contact page</Link>.</p>
  </section>;
}
