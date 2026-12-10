"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { expert, expertAlert, expertCall, expertDirectory, expertPayouts, expertStudio, ownExpert, type Expert, type ExpertCall } from "@conviya/contracts";
import { Field, Notice } from "@conviya/ui";
import { ArrowLeft, BadgeCheck, Bell, BellOff, Clock, Copy, Download, Languages, MessageCircle, Phone, PhoneOff, Share2, Star, Wallet as WalletIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ApiError, api, errorMessage, useAccount } from "@/lib/client";
import { AgeCheck } from "./age-check";
import { Call } from "./call";
import { track } from "./tracking";
import { TopUp, inr, useWallet } from "./wallet";

const ADVICE_ONLY = new Set(["health", "wellness", "legal"]);
const callHistory = z.array(expertCall);

function useDirectory() {
  return useQuery({ queryKey: ["experts"], refetchInterval: 20_000, queryFn: ({ signal }) => api("/experts", expertDirectory, undefined, signal) });
}

function Rating({ value, count }: { value: number | null; count: number }) {
  if (!value) return <span className="muted">New</span>;
  return <span className="expert-rating"><Star size={14} fill="currentColor" /> {value.toFixed(1)} <small>({count})</small></span>;
}

function Status({ item }: { item: Pick<Expert, "online" | "busy"> }) {
  return <span className={"expert-status " + (item.online ? "is-online" : item.busy ? "is-busy" : "")}>
    {item.online ? "Online now" : item.busy ? "On a call" : "Offline"}</span>;
}

export function ExpertDirectory() {
  const directory = useDirectory();
  const account = useAccount();
  const balance = useWallet(!!account.data);
  const [category, setCategory] = useState<string>("");
  const data = directory.data;
  const experts = data?.experts.filter(item => !category || item.category === category) ?? [];
  return <section className="experts-live" aria-labelledby="experts-list-title">
    <div className="experts-bar">
      <div><h2 id="experts-list-title">Talk to an expert now</h2>
        <p>Pay by the minute from your wallet. You see the rate before you call, and you can end any time.</p></div>
      <div className="action-row">
        {account.data && <Link className="button button-outline" href="/wallet"><WalletIcon size={16} /> {balance.data ? inr(balance.data.balance_inr) : "Wallet"}</Link>}
        <Link className="button button-ghost" href="/experts/studio">Become an expert</Link>
      </div>
    </div>
    {data && <div className="chip-row" role="group" aria-label="Category">
      <button type="button" className="chip" aria-pressed={!category} onClick={() => setCategory("")}>All</button>
      {data.categories.map(item => <button key={item.id} type="button" className="chip" aria-pressed={category === item.id}
        onClick={() => setCategory(item.id)}>{item.label}</button>)}
    </div>}
    {directory.isPending && <Notice>Loading experts…</Notice>}
    {directory.isError && <Notice error>{errorMessage(directory.error)}</Notice>}
    {data && (experts.length ? <ul className="expert-grid">
      {experts.map(item => <li key={item.id}><Link className="expert-card" href={"/experts/" + item.id}>
        <div className="expert-card-top"><span className="expert-avatar" aria-hidden="true">{item.name.slice(0, 1)}</span>
          <div><strong>{item.name} <BadgeCheck size={15} aria-label="Verified" /></strong><small>{item.category_label}</small></div></div>
        <p>{item.headline}</p>
        <div className="expert-meta"><Status item={item} /><Rating value={item.rating} count={item.ratings} /></div>
        <div className="expert-meta"><span><Languages size={14} /> {item.languages.join(", ")}</span><strong>{inr(item.rate_inr)}/min</strong></div>
        {!item.online && item.usual_hours && <small className="muted"><Clock size={13} /> Usually online {item.usual_hours}</small>}
      </Link></li>)}
    </ul> : <div className="empty-state">
      <p><strong>{category ? "No experts in this category yet." : "Our first experts are being reviewed now."}</strong></p>
      <p>Are you a coach, counsellor, consultant or teacher? Apply today and set your own per-minute rate.</p>
      <Link className="button button-primary" href="/experts/studio">Apply as an expert</Link>
    </div>)}
  </section>;
}

function OnlineAlert({ id, name }: { id: string; name: string }) {
  const client = useQueryClient();
  const alert = useQuery({ queryKey: ["expert-alert", id], queryFn: ({ signal }) => api(`/experts/${id}/alert`, expertAlert, undefined, signal) });
  const change = useMutation({
    mutationFn: (on: boolean) => api(`/experts/${id}/alert`, expertAlert, { on }),
    onSuccess: value => { client.setQueryData(["expert-alert", id], value); if (value.on) track("Lead", { content_name: "Expert online alert" }); },
  });
  if (!alert.data) return null;
  return <div className="online-alert">
    {alert.data.on ? <>
      <p><Bell size={16} /> We will email you once when {name} goes online.</p>
      <button className="button button-ghost button-small" disabled={change.isPending} onClick={() => change.mutate(false)}><BellOff size={15} /> Cancel</button>
    </> : <button className="button button-outline" disabled={change.isPending} onClick={() => change.mutate(true)}>
      <Bell size={16} /> Email me when {name} is online</button>}
    {change.isError && <Notice error>{errorMessage(change.error)}</Notice>}
  </div>;
}

export function ExpertProfile({ id }: { id: string }) {
  const router = useRouter();
  const account = useAccount();
  const signedIn = !!account.data;
  const balance = useWallet(signedIn);
  const profile = useQuery({ queryKey: ["experts", id], refetchInterval: 10_000, queryFn: ({ signal }) => api("/experts/" + id, expert, undefined, signal) });
  const start = useMutation({
    mutationFn: () => api(`/experts/${id}/call`, expertCall, {}),
    onSuccess: call => router.push("/experts/call/" + call.id),
  });
  if (profile.isPending) return <Notice>Loading…</Notice>;
  if (profile.isError) return <section className="content-panel"><Notice error>{errorMessage(profile.error)}</Notice><Link href="/experts">All experts</Link></section>;
  const item = profile.data;
  const minimum = item.rate_inr * 5;
  const funds = balance.data?.balance_inr ?? 0;
  const short = signedIn && balance.data && funds < minimum;
  return <section className="content-panel connect-panel expert-profile">
    <Link className="back-link" href="/experts"><ArrowLeft size={16} /> All experts</Link>
    <div className="expert-card-top"><span className="expert-avatar expert-avatar-lg" aria-hidden="true">{item.name.slice(0, 1)}</span>
      <div><h1>{item.name} <BadgeCheck size={20} aria-label="Verified by Trust Meet" /></h1><p>{item.headline}</p>
        <div className="expert-meta"><Status item={item} /><Rating value={item.rating} count={item.ratings} />
          <span>{item.category_label}</span><span>{item.experience_years} year{item.experience_years === 1 ? "" : "s"}’ experience</span></div></div></div>
    <div className="rate-box">
      <div><span className="eyebrow">Rate</span><strong>{inr(item.rate_inr)} per minute</strong>
        <small>Charged per started minute from your wallet. You can end the call at any time.</small></div>
      <table className="cost-table"><caption>What a call costs</caption><tbody>
        {[5, 10, 15, 30].map(minutes => <tr key={minutes}><th scope="row">{minutes} minutes</th><td>{inr(item.rate_inr * minutes)}</td></tr>)}
      </tbody></table>
    </div>
    {!signedIn ? <div className="action-row">
      <Link className="button button-primary" href={`/account/register?next=/experts/${id}`}>Create a free account to call</Link>
      <Link className="button button-outline" href={`/account/login?next=/experts/${id}`}>Sign in</Link></div> :
      !account.data!.eligible ? <div className="pass-age"><p>Confirm you are 18+ to call an expert.</p><AgeCheck /></div> :
      short ? <div className="topup-inline"><p>You need at least <strong>{inr(minimum)}</strong> (5 minutes) to start a call. Your balance is {inr(funds)}.</p>
        <TopUp suggest={minimum - funds} /></div> :
      <div className="action-row">
        <button className="button button-primary" disabled={!item.online || start.isPending} onClick={() => start.mutate()}>
          <Phone size={17} /> {item.online ? `Call now · ${inr(item.rate_inr)}/min` : item.busy ? "On another call" : "Offline right now"}</button>
        {balance.data && <span className="muted">Balance {inr(funds)} · about {Math.floor(funds / item.rate_inr)} minutes</span>}
      </div>}
    {start.isError && <Notice error>{errorMessage(start.error)}</Notice>}
    {!item.online && signedIn && account.data!.eligible && <OnlineAlert id={id} name={item.name} />}
    {!item.online && <p className="pass-note">{item.usual_hours ? <><strong>Usually online {item.usual_hours}.</strong> </> : null}Experts go online when they are free to take calls. This page updates by itself.</p>}
    <h2>About</h2>
    <p className="prewrap">{item.bio}</p>
    <p><Languages size={15} /> Speaks {item.languages.join(", ")}</p>
    {ADVICE_ONLY.has(item.category) && <Notice>Experts give general guidance over video. This is not emergency help: in an emergency in India, call 112.</Notice>}
  </section>;
}

const endedText: Record<string, string> = {
  client: "You ended the call.", expert: "The expert ended the call.", balance: "The call ended because your wallet balance ran out.",
  limit: "The call reached the 2-hour limit.", left: "The call ended because one side lost connection.",
};

function Summary({ call }: { call: ExpertCall }) {
  const client = useQueryClient();
  const rate = useMutation({
    mutationFn: (rating: number) => api(`/expert-calls/${call.id}/rate`, z.null(), { rating }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["expert-call", call.id] }),
  });
  const reason = call.role === "client" ? endedText[call.end_reason ?? ""] : call.end_reason === "expert" ? "You ended the call." :
    call.end_reason === "client" ? "The client ended the call." : endedText[call.end_reason ?? ""];
  if (call.state !== "ended") return <section className="content-panel connect-panel">
    <h1>{call.state === "declined" ? `${call.expert.name} could not take the call` : call.state === "missed" ? "No answer" : "Call cancelled"}</h1>
    <p>{call.role === "client" ? "You were not charged. Try another expert who is online now." : "This request is closed."}</p>
    <Link className="button button-primary" href={call.role === "client" ? "/experts" : "/experts/studio"}>{call.role === "client" ? "See experts online" : "Back to your studio"}</Link>
  </section>;
  return <section className="content-panel connect-panel call-summary">
    <h1>Call with {call.partner} ended</h1>
    {reason && <p>{reason}</p>}
    <dl className="summary-facts">
      <div><dt>Minutes</dt><dd>{call.minutes}</dd></div>
      <div><dt>Rate</dt><dd>{inr(call.rate_inr)}/min</dd></div>
      {call.role === "client" ? <><div><dt>Total charged</dt><dd>{inr(call.charged_inr ?? 0)}</dd></div>
        <div><dt>Wallet balance</dt><dd>{inr(call.balance_inr ?? 0)}</dd></div></> :
        <div><dt>You earned</dt><dd>{inr(call.earned_inr ?? 0)}</dd></div>}
    </dl>
    {call.role === "client" && call.minutes > 0 && <div className="rate-call">
      <p>{call.rating ? "Thanks for rating this call." : `How was your call with ${call.expert.name}?`}</p>
      <div className="star-row" role="group" aria-label="Rate the call">
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" aria-label={`${value} star${value > 1 ? "s" : ""}`}
          aria-pressed={(call.rating ?? 0) >= value} disabled={rate.isPending} onClick={() => rate.mutate(value)}>
          <Star size={24} fill={(call.rating ?? 0) >= value ? "currentColor" : "none"} /></button>)}
      </div>
    </div>}
    <div className="action-row">
      {call.role === "client" ? <><Link className="button button-primary" href={"/experts/" + call.expert.id}>Call again</Link>
        <Link className="button button-outline" href="/wallet">Wallet</Link></> :
        <Link className="button button-primary" href="/experts/studio">Back to your studio</Link>}
    </div>
  </section>;
}

export function ExpertCallView({ id }: { id: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const call = useQuery<ExpertCall>({
    queryKey: ["expert-call", id], refetchInterval: query => {
      const state = query.state.data?.state;
      return state === "requested" || state === "active" ? 3_000 : false;
    },
    queryFn: ({ signal }) => api("/expert-calls/" + id, expertCall, undefined, signal),
  });
  const act = useMutation({
    mutationFn: (verb: "end" | "accept" | "decline") => api(`/expert-calls/${id}/${verb}`, expertCall, {}),
    onSuccess: data => client.setQueryData(["expert-call", id], data),
  });
  const [clock, setClock] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClock(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    // Keep the wallet figure elsewhere up to date once the call is over.
    if (call.data && call.data.state !== "active" && call.data.state !== "requested") void client.invalidateQueries({ queryKey: ["wallet"] });
  }, [call.data, client]);
  if (call.isPending) return <Notice>Loading call…</Notice>;
  if (call.isError) return <section className="content-panel"><Notice error>{errorMessage(call.error)}</Notice>
    <button className="button button-outline" onClick={() => router.push("/experts")}>Back to experts</button></section>;
  const value = call.data;
  if (value.state === "requested") {
    const left = value.ends_at ? Math.max(0, Math.ceil((Date.parse(value.ends_at) - clock) / 1000)) : 0;
    return <section className="content-panel connect-panel calling">
      <span className="calling-pulse" aria-hidden="true"><Phone size={28} /></span>
      {value.role === "client" ? <>
        <h1>Calling {value.expert.name}…</h1>
        <p>Waiting for them to accept ({left}s). You are charged {inr(value.rate_inr)}/min only once the call starts.</p>
        <button className="button button-danger" disabled={act.isPending} onClick={() => act.mutate("end")}><PhoneOff size={17} /> Cancel</button>
      </> : <>
        <h1>{value.partner} is calling</h1>
        <p>{inr(value.rate_inr)}/min · {left}s to answer</p>
        <div className="action-row"><button className="button button-primary" disabled={act.isPending} onClick={() => act.mutate("accept")}><Phone size={17} /> Accept</button>
          <button className="button button-outline" disabled={act.isPending} onClick={() => act.mutate("decline")}>Decline</button></div>
      </>}
      {act.isError && <Notice error>{errorMessage(act.error)}</Notice>}
    </section>;
  }
  if (value.state !== "active") return <Summary call={value} />;
  const secondsLeft = value.ends_at ? Math.max(0, Math.ceil((Date.parse(value.ends_at) - clock) / 1000)) : 0;
  const low = value.role === "client" && secondsLeft < 120;
  return <section className="content-panel connect-panel expert-call">
    <div className="call-meter" role="status">
      <span><Clock size={15} /> {value.minutes} min · {inr(value.rate_inr)}/min</span>
      {value.role === "client" ? <span>Spent {inr(value.charged_inr ?? 0)} · Balance {inr(value.balance_inr ?? 0)}</span> :
        <span>You have earned {inr(value.earned_inr ?? 0)} on this call</span>}
    </div>
    {low && <div className="topup-inline"><Notice>About {Math.ceil(secondsLeft / 60)} minute{secondsLeft > 60 ? "s" : ""} left on your balance. Add money to keep talking.</Notice><TopUp suggest={value.rate_inr * 10} /></div>}
    <Call key={id} basePath="/expert-calls/" autoStartMedia busy={act.isPending}
      call={{ id, mode: "video", partner: value.partner, expires_at: value.ends_at ?? new Date().toISOString() }}
      onEnd={() => act.mutate("end")} />
  </section>;
}

// ---------- The expert's own studio: apply, then take calls ----------

/** The expert's own booking link, ready to share with their clients and followers. */
function ShareKit({ id, name, headline, rate }: { id: string; name: string; headline: string; rate: number }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setOrigin(window.location.origin); setCanShare("share" in navigator); }, []);
  // Tagged so the console shows how many sign-ups and payments each expert brings.
  const link = `${origin}/experts/${id}?utm_source=expert&utm_medium=share&utm_campaign=${id.slice(0, 8)}`;
  const text = `Book a one-to-one video call with me on Trust Meet: ${headline}. ${inr(rate)}/min, pay only for the minutes we talk. ${link}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); }
  };
  const share = async () => {
    try { await navigator.share({ title: `${name} on Trust Meet`, text, url: link }); } catch { /* Closed without sharing. */ }
  };
  return <div className="share-kit">
    <div><strong><Share2 size={16} /> Bring your own clients</strong>
      <small>Share your page on WhatsApp, Instagram or LinkedIn. People who sign up from it can call you straight away, and your page shows a preview card with your name and rate.</small></div>
    <input className="share-link" readOnly value={link} aria-label="Your profile link" onFocus={event => event.target.select()} />
    <div className="action-row">
      <button type="button" className="button button-outline" onClick={() => void copy()}><Copy size={16} /> {copied ? "Link copied" : "Copy link"}</button>
      <a className="button button-primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Share on WhatsApp</a>
      {canShare && <button type="button" className="button button-ghost" onClick={() => void share()}>More…</button>}
    </div>
  </div>;
}

function Application({ studio, onSaved }: { studio: z.infer<typeof expertStudio>; onSaved: () => void }) {
  const current = studio.profile;
  const [rate, setRate] = useState(current?.rate_inr ?? 15);
  const save = useMutation({
    mutationFn: (form: FormData) => api("/experts/me", ownExpert, {
      name: form.get("name"), headline: form.get("headline"), category: form.get("category"), bio: form.get("bio"),
      languages: String(form.get("languages")).split(",").map(item => item.trim()).filter(Boolean),
      experience_years: Number(form.get("experience_years")), qualifications: form.get("qualifications"),
      payout_upi: form.get("payout_upi"), rate_inr: Number(form.get("rate_inr")), usual_hours: String(form.get("usual_hours") ?? "").trim(),
      agree: form.get("agree") === "on",
    }),
    onSuccess: saved => {
      if (!current) track("SubmitApplication", { content_name: "Expert application" }, "expert-" + saved.id);
      onSaved();
    },
  });
  const [low, high] = studio.rate_range_inr;
  const share = rate - (rate * studio.fee_percent) / 100;
  const error = save.error instanceof ApiError && save.error.status === 422 ? "Check the fields: a short bio needs at least 80 characters, the UPI ID looks like name@bank, and usual hours use only letters, numbers and simple punctuation." : save.isError ? errorMessage(save.error) : "";
  return <form className="form-stack expert-form" onSubmit={event => { event.preventDefault(); save.mutate(new FormData(event.currentTarget)); }}>
    <Field label="Name people will see" name="name" defaultValue={current?.name} minLength={2} maxLength={60} required />
    <Field label="Headline" name="headline" defaultValue={current?.headline} placeholder="e.g. Career coach for software engineers" minLength={8} maxLength={80} required />
    <label className="field">Category<select name="category" defaultValue={current?.category ?? ""} required>
      <option value="" disabled>Choose a category</option>
      {studio.categories.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <label className="field">About you<textarea name="bio" defaultValue={current?.bio} rows={6} minLength={80} maxLength={1500} required
      placeholder="Who you help, how you help, and what people can expect from a call. At least 80 characters." /></label>
    <Field label="Languages (comma separated)" name="languages" defaultValue={current?.languages.join(", ") ?? "English, Hindi"} required />
    <Field label="Years of experience" name="experience_years" type="number" min={0} max={60} defaultValue={current?.experience_years ?? 1} required />
    <label className="field">Qualifications (seen only by our review team)<textarea name="qualifications" defaultValue={current?.qualifications} rows={4} minLength={10} maxLength={1000} required
      placeholder="Degrees, certificates, registration numbers, links to your work. We check these before approving." /></label>
    <Field label="UPI ID for payouts (seen only by our team)" name="payout_upi" defaultValue={current?.payout_upi} placeholder="name@bank" required />
    <label className="field">Your rate per minute (₹{low} to ₹{high})
      <input name="rate_inr" type="number" min={low} max={high} step={1} value={rate} onChange={event => setRate(Number(event.target.value))} required /></label>
    <Field label="When are you usually online? (optional)" name="usual_hours" defaultValue={current?.usual_hours} maxLength={60}
      placeholder="e.g. Mon-Fri 8-10 pm, Sat mornings" />
    <p className="rate-note">At {inr(rate)}/min you earn <strong>{inr(share)}</strong> a minute ({inr(share * 30)} for a 30-minute call). Trust Meet keeps {studio.fee_percent}% for payments, video and support.</p>
    <label className="check"><input type="checkbox" name="agree" required /> I hold the qualifications I listed. I give general guidance, not emergency services, and I agree to the <Link href="/terms">terms</Link> and to Trust Meet keeping {studio.fee_percent}% of each paid minute.</label>
    <button className="button button-primary" disabled={save.isPending}>{save.isPending ? "Saving…" : current ? "Save changes" : "Submit application"}</button>
    {current?.status === "approved" && <p className="pass-note">Changing anything other than your rate or usual hours sends your profile back for a quick review.</p>}
    {error && <Notice error>{error}</Notice>}
  </form>;
}

export function ExpertStudio() {
  const account = useAccount();
  const client = useQueryClient();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const studio = useQuery({
    queryKey: ["expert-studio"], enabled: !!account.data, refetchInterval: 3_000,
    queryFn: ({ signal }) => api("/experts/me", expertStudio, undefined, signal),
  });
  const history = useQuery({
    queryKey: ["expert-history"], enabled: studio.data?.profile?.status === "approved", refetchInterval: 30_000,
    queryFn: ({ signal }) => api("/expert-calls/history", callHistory, undefined, signal),
  });
  const availability = useMutation({
    mutationFn: (available: boolean) => api("/experts/me/availability", ownExpert, { available }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["expert-studio"] }),
  });
  const payouts = useQuery({
    queryKey: ["expert-payouts"], enabled: studio.data?.profile?.status === "approved",
    queryFn: ({ signal }) => api("/experts/me/payouts", expertPayouts, undefined, signal),
  });
  const askPayout = useMutation({
    mutationFn: () => api("/experts/me/payout-request", ownExpert, {}),
    onSuccess: () => client.invalidateQueries({ queryKey: ["expert-studio"] }),
  });
  const answer = useMutation({
    mutationFn: ({ id, verb }: { id: string; verb: "accept" | "decline" }) => api(`/expert-calls/${id}/${verb}`, expertCall, {}),
    onSuccess: call => { if (call.state === "active") router.push("/experts/call/" + call.id); else void studio.refetch(); },
  });
  const incoming = studio.data?.incoming;
  useEffect(() => {
    if (incoming?.state !== "requested") return;
    const title = document.title;
    document.title = `📞 ${incoming.partner} is calling`;
    return () => { document.title = title; };
  }, [incoming?.state, incoming?.partner]);

  if (account.isPending) return <Notice>Loading…</Notice>;
  if (!account.data) return <section className="content-panel connect-panel">
    <h1>Become a Trust Meet expert</h1>
    <p>Give one-to-one video advice, set your own per-minute rate and get paid for every minute.</p>
    <div className="action-row"><Link className="button button-primary" href="/account/register?next=/experts/studio">Create a free account</Link>
      <Link className="button button-outline" href="/account/login?next=/experts/studio">Sign in</Link></div>
  </section>;
  if (!account.data.eligible) return <section className="content-panel connect-panel">
    <h1>Become a Trust Meet expert</h1><p>Experts must be 18 or older.</p><AgeCheck /></section>;
  if (studio.isPending) return <Notice>Loading…</Notice>;
  if (studio.isError) return <Notice error>{errorMessage(studio.error)}</Notice>;
  const data = studio.data;
  const profile = data.profile;
  const saved = () => { setEditing(false); void client.invalidateQueries({ queryKey: ["expert-studio"] }); };

  if (!profile || editing) return <section className="content-panel connect-panel">
    <Link className="back-link" href="/experts"><ArrowLeft size={16} /> Expert Sessions</Link>
    <h1>{profile ? "Edit your expert profile" : "Apply to become an expert"}</h1>
    {!profile && <ol className="onboard-steps">
      <li><strong>Apply</strong> with your profile, qualifications and rate.</li>
      <li><strong>Get approved.</strong> Our team checks every expert, usually within 2 working days.</li>
      <li><strong>Go online</strong> from this page and take calls. Earnings are paid to your UPI ID.</li>
    </ol>}
    <Application studio={data} onSaved={saved} />
    {profile && <button className="button button-ghost" onClick={() => setEditing(false)}>Cancel</button>}
  </section>;

  const header = <>
    <Link className="back-link" href="/experts"><ArrowLeft size={16} /> Expert Sessions</Link>
    <h1>Your expert studio</h1>
  </>;
  if (profile.status === "pending") return <section className="content-panel connect-panel">{header}
    <Notice>Thanks, {profile.name}. Your application is being reviewed. We usually reply within 2 working days, and this page updates when you are approved.</Notice>
    <button className="button button-outline" onClick={() => setEditing(true)}>Edit application</button></section>;
  if (profile.status === "rejected") return <section className="content-panel connect-panel">{header}
    <Notice error>Your application was not approved{profile.review_note ? `: ${profile.review_note}` : "."}</Notice>
    <p>You can update it and apply again.</p>
    <button className="button button-primary" onClick={() => setEditing(true)}>Update and reapply</button></section>;
  if (profile.status === "suspended") return <section className="content-panel connect-panel">{header}
    <Notice error>Your expert profile is suspended{profile.review_note ? `: ${profile.review_note}` : "."} Contact us from the contact page.</Notice></section>;

  const share = profile.rate_inr - (profile.rate_inr * data.fee_percent) / 100;
  return <section className="content-panel connect-panel expert-studio">
    {header}
    {incoming && (incoming.state === "requested" ? <div className="incoming" role="alert">
      <span className="calling-pulse" aria-hidden="true"><Phone size={24} /></span>
      <div><strong>{incoming.partner} is calling</strong><small>{inr(incoming.rate_inr)}/min · you earn {inr(share)}/min</small></div>
      <div className="action-row">
        <button className="button button-primary" disabled={answer.isPending} onClick={() => answer.mutate({ id: incoming.id, verb: "accept" })}><Phone size={17} /> Accept</button>
        <button className="button button-outline" disabled={answer.isPending} onClick={() => answer.mutate({ id: incoming.id, verb: "decline" })}>Decline</button>
      </div>
    </div> : <div className="incoming"><strong>You are on a call with {incoming.partner}</strong>
      <Link className="button button-primary" href={"/experts/call/" + incoming.id}>Return to call</Link></div>)}
    {answer.isError && <Notice error>{errorMessage(answer.error)}</Notice>}
    <div className="availability">
      <div><strong>{profile.available ? "You are online" : "You are offline"}</strong>
        <small>{profile.available ? "Clients can call you while this page is open. Keep it open to receive calls." : "Go online when you are free to take calls."}</small></div>
      <button className={"button " + (profile.available ? "button-outline" : "button-primary")} disabled={availability.isPending}
        onClick={() => availability.mutate(!profile.available)}>{profile.available ? "Go offline" : "Go online"}</button>
    </div>
    <div className="stat-tiles">
      <div><span>Your rate</span><strong>{inr(profile.rate_inr)}/min</strong><small>You earn {inr(share)}/min</small></div>
      <div><span>Earned</span><strong>{inr(profile.earned_inr)}</strong><small>{profile.minutes_total} minutes</small></div>
      <div><span>To be paid</span><strong>{inr(profile.owed_inr)}</strong><small>Paid out {inr(profile.paid_out_inr)} to {profile.payout_upi}</small>
        {profile.payout_requested_at ? <small className="wallet-in">Payout asked on {new Date(profile.payout_requested_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</small> :
          profile.owed_inr >= profile.min_payout_inr && <button className="button button-primary button-small" disabled={askPayout.isPending}
            onClick={() => askPayout.mutate()}>Ask for payout</button>}</div>
      <div><span>Rating</span><strong>{profile.rating ? `${profile.rating.toFixed(1)} ★` : "—"}</strong><small>{profile.ratings} ratings</small></div>
    </div>
    <ShareKit id={profile.id} name={profile.name} headline={profile.headline} rate={profile.rate_inr} />
    {askPayout.isError && <Notice error>{errorMessage(askPayout.error)}</Notice>}
    <p className="pass-note">Earnings are paid to your UPI ID every week, or within 2 working days when you ask for a payout (from {inr(profile.min_payout_inr)}). Payment, video and support costs are covered by Trust Meet’s {data.fee_percent}% share.</p>
    <div className="action-row">
      <Link className="button button-outline" href={"/experts/" + profile.id}>See your public profile</Link>
      <button className="button button-ghost" onClick={() => setEditing(true)}>Edit profile or rate</button>
    </div>
    <div className="section-row"><h2>Payouts</h2>
      <a className="button button-outline button-small" href="/api/experts/me/statement" download><Download size={15} /> Earnings statement (CSV)</a></div>
    {payouts.data?.length ? <ul className="wallet-history">{payouts.data.map(item => <li key={item.created_at}>
      <span><strong>Paid to {profile.payout_upi}</strong><small>{new Date(item.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })} · Ref {item.reference}</small></span>
      <span>{inr(item.amount_inr)}</span></li>)}</ul> : <p className="muted">No payouts yet.</p>}
    <h2>Recent calls</h2>
    {history.data?.length ? <ul className="wallet-history">{history.data.filter(call => call.role === "expert").map(call => <li key={call.id}>
      <span><strong>{call.partner}</strong><small>{new Date(call.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {call.state === "ended" ? `${call.minutes} min` : call.state}</small></span>
      <span className="wallet-in">{call.state === "ended" ? "+" + inr(call.earned_inr ?? 0) : ""}</span>
    </li>)}</ul> : <p className="muted">No calls yet. Go online and share your profile link to get your first client.</p>}
  </section>;
}
