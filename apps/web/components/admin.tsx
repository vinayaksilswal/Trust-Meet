"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@conviya/ui";
import { Activity, AlertTriangle, BadgeCheck, CheckCircle2, CircleAlert, Crown, Eye, EyeOff, Gauge, History, IndianRupee,
  LayoutDashboard, Search, Settings2, ShieldAlert, Users, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { api, errorMessage, useAccount } from "@/lib/client";
import { ColumnChart } from "./admin-charts";

const nullableNumber = z.number().nullable();
const overviewSchema = z.object({
  users: z.object({ total: z.number(), verified: z.number(), new_24h: z.number(), new_7d: z.number(), suspended: z.number() }),
  activity: z.object({ online_now: nullableNumber, active_calls: z.number(), calls_24h: z.number(), calls_7d: z.number(),
    avg_call_minutes_7d: nullableNumber, live_lounges: z.number(), open_private_rooms: z.number() }),
  communities: z.object({ total: z.number(), posts_24h: z.number(), comments_24h: z.number(), joins_7d: z.number() }),
  growth: z.object({ invites_claimed_7d: z.number(), invites_rewarded_7d: z.number(), invited_share_7d: nullableNumber }),
  revenue: z.object({ active_plus: z.number(), estimated_mrr_inr: z.number(), passes_30d: z.number(), pass_revenue_30d_inr: z.number(),
    premium_active: z.number() }),
  safety: z.object({ open_reports: z.number(), urgent_reports: z.number(), actions_24h: z.number() }),
  generated_at: z.string(),
});
const seriesSchema = z.object({ days: z.array(z.string()), series: z.record(z.string(), z.array(z.number())) });
const check = z.object({ ok: z.boolean() }).passthrough();
const healthSchema = z.object({
  ok: z.boolean(),
  checks: z.object({
    database: check.extend({ revision: z.string().nullable(), expected: z.string().nullable() }),
    redis: check.extend({ latency_ms: nullableNumber }),
    maintenance: check.extend({ heartbeat: z.boolean(), seconds_left: nullableNumber, required: z.boolean() }),
    media: check.extend({ provider: z.string(), status: z.string() }),
  }),
  flags: z.record(z.string(), z.union([z.boolean(), z.string()])),
  checked_at: z.string(),
});
const person = z.object({ id: z.uuid(), name: z.string(), email: z.string(), status: z.string(), created_at: z.string() });
const userRow = person.extend({ verified: z.boolean(), plan: z.enum(["free", "pass", "plus"]), reports: z.number(), gender: z.string().nullable() });
const userDetail = z.object({
  account: person.extend({ gender: z.string().nullable(), staff_role: z.string().nullable() }),
  eligibility: z.object({ verified: z.boolean(), checked_at: z.string().nullable() }),
  plan: z.object({ plus: z.boolean(), subscription_status: z.string().nullable(), renews_at: z.string().nullable(), premium_until: z.string().nullable() }),
  activity: z.object({ calls: z.number(), posts: z.number(), comments: z.number(), invited: z.number(), invited_by: z.string().nullable() }),
  communities: z.array(z.object({ slug: z.string(), name: z.string(), role: z.string(), state: z.string() })),
  reports: z.array(z.object({ category: z.string(), state: z.string(), created_at: z.string(), reporter: z.string() })),
  actions: z.array(z.object({ action: z.string(), note: z.string(), created_at: z.string(), by: z.string() })),
});
const communityRow = z.object({ slug: z.string(), name: z.string(), category: z.string(), official: z.boolean(), status: z.string(),
  member_count: z.number(), post_count: z.number(), posts_7d: z.number(), open_reports: z.number(), created_at: z.string(), owner: z.string().nullable() });
const billingSchema = z.object({
  enabled: z.boolean(), plus_price_inr: z.number(), subscriptions_by_status: z.record(z.string(), z.number()),
  pass_revenue_inr: z.object({ last_30d: z.number(), all_time: z.number() }),
  subscriptions: z.array(z.object({ email: z.string(), status: z.string(), renews_at: z.string().nullable(), cancel_requested: z.boolean(), updated_at: z.string() })),
  orders: z.array(z.object({ email: z.string(), pass: z.string(), amount_inr: z.number(), created_at: z.string(), paid_at: z.string().nullable() })),
});
const controlsSchema = z.object({ announcement: z.string(), announcement_tone: z.enum(["info", "warning"]), signups_open: z.boolean(),
  matchmaking_open: z.boolean(), posting_open: z.boolean(), lounges_open: z.boolean() });
const settingsSchema = z.object({ controls: controlsSchema, updated_at: z.string().nullable(), updated_by: z.string().nullable() });
const auditSchema = z.object({ actions: z.array(z.object({ id: z.uuid(), action: z.string(), note: z.string(), created_at: z.string(), by: z.string(),
  subject: person.nullable() })) });

const number = new Intl.NumberFormat("en-IN");
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const date = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

type Tab = "overview" | "health" | "users" | "communities" | "billing" | "controls" | "audit";
const tabs: [Tab, string, typeof Gauge][] = [
  ["overview", "Overview", LayoutDashboard], ["health", "System health", Activity], ["users", "Users", Users],
  ["communities", "Communities", UsersRound], ["billing", "Billing", IndianRupee], ["controls", "Site controls", Settings2],
  ["audit", "Audit log", History],
];

export function AdminPortal() {
  const account = useAccount();
  const [tab, setTab] = useState<Tab>("overview");
  useEffect(() => {
    const fromHash = window.location.hash.slice(1) as Tab;
    if (tabs.some(([value]) => value === fromHash)) setTab(fromHash);
  }, []);
  function choose(value: Tab) {
    setTab(value);
    window.history.replaceState(null, "", "#" + value);
  }
  if (account.isPending) return <Notice>Loading…</Notice>;
  if (!account.data?.admin) return <div className="content-panel"><h1>Page not found</h1><p>This page doesn't exist.</p>
    <Link className="button button-primary" href="/">Go home</Link></div>;
  return <div className="admin">
    <header className="admin-head">
      <div><span className="eyebrow">Admin</span><h1>Operations</h1></div>
      <Link className="button button-outline button-small" href="/moderation"><ShieldAlert size={16} /> Moderation queue</Link>
    </header>
    <div className="admin-tabs" role="tablist" aria-label="Admin sections">
      {tabs.map(([value, label, Icon]) => <button key={value} role="tab" aria-selected={tab === value} onClick={() => choose(value)}>
        <Icon size={16} />{label}</button>)}
    </div>
    <div role="tabpanel">
      {tab === "overview" ? <Overview onTab={choose} /> : tab === "health" ? <Health /> : tab === "users" ? <UsersTab /> :
        tab === "communities" ? <CommunitiesTab /> : tab === "billing" ? <Billing /> : tab === "controls" ? <Controls /> : <Audit />}
    </div>
  </div>;
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>;
}

function StatusPill({ ok, good = "Healthy", bad = "Problem" }: { ok: boolean; good?: string; bad?: string }) {
  return <span className={"status-pill " + (ok ? "status-ok" : "status-bad")}>
    {ok ? <CheckCircle2 size={14} /> : <CircleAlert size={14} />}{ok ? good : bad}</span>;
}

function Overview({ onTab }: { onTab: (tab: Tab) => void }) {
  const [days, setDays] = useState(30);
  const data = useQuery({ queryKey: ["admin", "overview"], refetchInterval: 30_000,
    queryFn: ({ signal }) => api("/admin/overview", overviewSchema, undefined, signal) });
  const series = useQuery({ queryKey: ["admin", "series", days], placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api(`/admin/timeseries?days=${days}`, seriesSchema, undefined, signal) });
  const health = useQuery({ queryKey: ["admin", "health"], refetchInterval: 30_000,
    queryFn: ({ signal }) => api("/admin/health", healthSchema, undefined, signal) });
  if (data.isError) return <Notice error>{errorMessage(data.error)}</Notice>;
  if (!data.data) return <Notice>Loading the overview…</Notice>;
  const { users, activity, communities, growth, revenue, safety } = data.data;
  const charts: [string, string, (value: number) => string][] = [
    ["signups", "Sign-ups", value => number.format(value)], ["verified", "Verified 18+", value => number.format(value)],
    ["calls", "Calls started", value => number.format(value)], ["posts", "Community posts", value => number.format(value)],
    ["community_joins", "Community joins", value => number.format(value)], ["pass_revenue_inr", "Day-pass revenue", value => rupees.format(value)],
  ];
  return <>
    {health.data && !health.data.ok && <button className="health-alert" onClick={() => onTab("health")}>
      <AlertTriangle size={18} /><span><strong>A system check is failing.</strong> Live calls or other features may be down. Open System health for details.</span></button>}
    <section className="admin-section" aria-labelledby="kpi-title">
      <h2 id="kpi-title" className="sr-only">Key numbers</h2>
      <div className="stat-groups">
        <div className="stat-group"><h3><Users size={15} /> People</h3>
          <Stat label="Accounts" value={number.format(users.total)} hint={`${number.format(users.verified)} verified 18+`} />
          <Stat label="New in 24 hours" value={number.format(users.new_24h)} hint={`${number.format(users.new_7d)} in 7 days`} />
          <Stat label="Online now" value={activity.online_now === null ? "—" : number.format(activity.online_now)} hint={`${users.suspended} suspended`} /></div>
        <div className="stat-group"><h3><Activity size={15} /> Activity</h3>
          <Stat label="Calls in 24 hours" value={number.format(activity.calls_24h)} hint={`${activity.active_calls} active now`} />
          <Stat label="Average call" value={activity.avg_call_minutes_7d === null ? "—" : `${activity.avg_call_minutes_7d} min`} hint="Last 7 days" />
          <Stat label="Live lounges" value={number.format(activity.live_lounges)} hint={`${activity.open_private_rooms} private rooms open`} /></div>
        <div className="stat-group"><h3><UsersRound size={15} /> Communities</h3>
          <Stat label="Communities" value={number.format(communities.total)} hint={`${number.format(communities.joins_7d)} joins in 7 days`} />
          <Stat label="Posts in 24 hours" value={number.format(communities.posts_24h)} hint={`${number.format(communities.comments_24h)} comments`} />
          <Stat label="From invites" value={growth.invited_share_7d === null ? "—" : `${Math.round(growth.invited_share_7d * 100)}%`}
            hint={`${growth.invites_claimed_7d} invited sign-ups in 7 days`} /></div>
        <div className="stat-group"><h3><IndianRupee size={15} /> Revenue</h3>
          <Stat label="Plus subscribers" value={number.format(revenue.active_plus)} hint={`≈ ${rupees.format(revenue.estimated_mrr_inr)} a month`} />
          <Stat label="Day passes, 30 days" value={rupees.format(revenue.pass_revenue_30d_inr)} hint={`${revenue.passes_30d} sold`} />
          <Stat label="Premium active" value={number.format(revenue.premium_active)} hint="Passes, grants and invites" /></div>
        <div className="stat-group"><h3><ShieldAlert size={15} /> Safety</h3>
          <Stat label="Open reports" value={number.format(safety.open_reports)}
            hint={safety.urgent_reports ? <span className="urgent-text"><AlertTriangle size={12} /> {safety.urgent_reports} urgent</span> : "None urgent"} />
          <Stat label="Moderation actions" value={number.format(safety.actions_24h)} hint="Last 24 hours" /></div>
      </div>
    </section>
    <section className="admin-section" aria-labelledby="trend-title">
      <div className="admin-section-head"><h2 id="trend-title">Daily trends</h2>
        <div className="segmented" role="group" aria-label="Time range">
          {[7, 30, 90].map(value => <button key={value} aria-pressed={days === value} onClick={() => setDays(value)}>{value} days</button>)}
        </div></div>
      <p className="admin-note">Days are in India Standard Time. Hover a column for the exact figure, or open Show data for a table.</p>
      {series.isError ? <Notice error>{errorMessage(series.error)}</Notice> : !series.data ? <Notice>Loading trends…</Notice> :
        <div className="chart-grid">{charts.map(([key, title, format]) =>
          <ColumnChart key={key} title={title} days={series.data.days} values={series.data.series[key] ?? []} format={format} />)}</div>}
    </section>
  </>;
}

function Health() {
  const data = useQuery({ queryKey: ["admin", "health"], refetchInterval: 15_000,
    queryFn: ({ signal }) => api("/admin/health", healthSchema, undefined, signal) });
  if (data.isError) return <Notice error>{errorMessage(data.error)}</Notice>;
  if (!data.data) return <Notice>Checking systems…</Notice>;
  const { checks, flags } = data.data;
  const rows: [string, boolean, ReactNode, ReactNode][] = [
    ["Database", checks.database.ok, `Migration ${checks.database.revision ?? "unknown"}${checks.database.expected ? ` of ${checks.database.expected}` : ""}`,
      checks.database.ok ? null : "The database is behind the code. Run the migration (see docs/DEPLOYMENT.md)."],
    ["Redis", checks.redis.ok, checks.redis.latency_ms === null ? "Unreachable" : `${checks.redis.latency_ms} ms`,
      checks.redis.ok ? null : "Matching, presence and rate limits need Redis. Check REDIS_URL and the provider status."],
    ["Maintenance daemon", checks.maintenance.ok,
      checks.maintenance.heartbeat ? `Heartbeat fresh, ${checks.maintenance.seconds_left}s left` : checks.maintenance.required ? "No heartbeat" : "Not required in this environment",
      checks.maintenance.ok ? null : "Calls are refused until the daemon reports in. Check the maintenance service logs in Vercel: it may not be running, may fail at startup, or may be pointed at a different Redis."],
    ["Media", checks.media.ok, `${checks.media.provider}: ${checks.media.status}`,
      checks.media.ok ? null : "Video and voice need the media provider. Check its credentials and presets."],
  ];
  return <>
    <div className="admin-section-head"><h2>System health</h2><StatusPill ok={data.data.ok} good="All systems healthy" bad="Needs attention" /></div>
    <p className="admin-note">Checked {when(data.data.checked_at)}. Refreshes every 15 seconds.</p>
    <ul className="health-list">{rows.map(([name, ok, detail, advice]) => <li key={name} className={ok ? "" : "health-bad"}>
      <div><strong>{name}</strong><span>{detail}</span>{advice && <p>{advice}</p>}</div><StatusPill ok={ok} />
    </li>)}</ul>
    <h3 className="admin-subhead">Deployment flags</h3>
    <p className="admin-note">Set through environment variables and changed by redeploying. Use Site controls for switches that apply instantly.</p>
    <dl className="flag-list">{Object.entries(flags).map(([key, value]) => <div key={key}><dt>{key.replaceAll("_", " ")}</dt>
      <dd>{typeof value === "boolean" ? <span className={"flag " + (value ? "flag-on" : "flag-off")}>{value ? "On" : "Off"}</span> : value}</dd></div>)}</dl>
  </>;
}

function UsersTab() {
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [status, setStatus] = useState<"" | "active" | "suspended">("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const list = useQuery({ queryKey: ["admin", "users", submitted, status, page], placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api(`/admin/users?${new URLSearchParams({ q: submitted, status, page: String(page) })}`,
      z.object({ users: z.array(userRow), more: z.boolean() }), undefined, signal) });
  return <div className={"split" + (selected ? " split-open" : "")}>
    <div className="split-main">
      <form className="admin-toolbar" onSubmit={event => { event.preventDefault(); setPage(0); setSubmitted(query.trim()); }}>
        <label className="admin-search"><Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Search by email or name" placeholder="Search by email or name" value={query}
            maxLength={254} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Account status" value={status} onChange={event => { setPage(0); setStatus(event.target.value as typeof status); }}>
          <option value="">All accounts</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
        <button className="button button-primary button-small">Search</button>
      </form>
      {list.isError ? <Notice error>{errorMessage(list.error)}</Notice> : !list.data ? <Notice>Loading accounts…</Notice> : <>
        <div className="table-scroll admin-table-wrap"><table className="admin-table">
          <thead><tr><th scope="col">Account</th><th scope="col">Status</th><th scope="col">18+</th><th scope="col">Plan</th>
            <th scope="col" className="num">Reports</th><th scope="col">Joined</th></tr></thead>
          <tbody>{list.data.users.map(user => <tr key={user.id} className={selected === user.id ? "row-selected" : undefined}>
            <td><button className="row-link" onClick={() => setSelected(user.id)}><strong>{user.name}</strong><small>{user.email}</small></button></td>
            <td><span className={"tag " + (user.status === "suspended" ? "tag-bad" : "tag-ok")}>{user.status === "suspended" ? "Suspended" : "Active"}</span></td>
            <td>{user.verified ? <BadgeCheck size={16} aria-label="Verified" className="ok-icon" /> : <span className="muted">No</span>}</td>
            <td>{user.plan === "plus" ? <span className="tag tag-plus">Plus</span> : user.plan === "pass" ? <span className="tag">Pass</span> : <span className="muted">Free</span>}</td>
            <td className="num">{user.reports || <span className="muted">0</span>}</td>
            <td>{date(user.created_at)}</td>
          </tr>)}</tbody>
        </table></div>
        {!list.data.users.length && <div className="mod-empty"><Search size={24} /><p>No accounts match.</p></div>}
        <div className="pager">
          <button className="button button-outline button-small" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1}</span>
          <button className="button button-outline button-small" disabled={!list.data.more} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </>}
    </div>
    {selected && <UserPanel id={selected} onClose={() => setSelected(null)} />}
  </div>;
}

function UserPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const client = useQueryClient();
  const [note, setNote] = useState("");
  const [days, setDays] = useState("3");
  const data = useQuery({ queryKey: ["admin", "user", id], queryFn: ({ signal }) => api(`/admin/users/${id}`, userDetail, undefined, signal) });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => api(`/admin/users/${id}/${path}`, z.unknown(), body),
    onSuccess: () => { setNote(""); return client.invalidateQueries({ queryKey: ["admin"] }); },
  });
  const detail = data.data;
  return <aside className="split-panel" aria-label="Account details">
    <button className="icon-button panel-close" aria-label="Close account details" onClick={onClose}><X size={18} /></button>
    {data.isError ? <Notice error>{errorMessage(data.error)}</Notice> : !detail ? <Notice>Loading account…</Notice> : <>
      <h2>{detail.account.name}</h2>
      <p className="panel-sub">{detail.account.email}</p>
      <div className="panel-tags">
        <span className={"tag " + (detail.account.status === "suspended" ? "tag-bad" : "tag-ok")}>{detail.account.status === "suspended" ? "Suspended" : "Active"}</span>
        {detail.eligibility.verified && <span className="tag tag-ok">18+ verified</span>}
        {detail.plan.plus && <span className="tag tag-plus">Plus</span>}
        {detail.account.staff_role && <span className="tag">Staff: {detail.account.staff_role}</span>}
      </div>
      <dl className="panel-facts">
        <div><dt>Joined</dt><dd>{date(detail.account.created_at)}</dd></div>
        <div><dt>Premium until</dt><dd>{detail.plan.premium_until ? when(detail.plan.premium_until) : "—"}</dd></div>
        <div><dt>Calls</dt><dd>{detail.activity.calls}</dd></div>
        <div><dt>Posts / comments</dt><dd>{detail.activity.posts} / {detail.activity.comments}</dd></div>
        <div><dt>Invited</dt><dd>{detail.activity.invited}</dd></div>
        <div><dt>Invited by</dt><dd>{detail.activity.invited_by ?? "—"}</dd></div>
      </dl>
      {detail.account.staff_role ? <p className="admin-note">Staff accounts are managed from the operator CLI.</p> : <div className="panel-actions">
        <label className="field"><span>Note for the audit log</span>
          <input value={note} maxLength={400} onChange={event => setNote(event.target.value)} placeholder="Optional" /></label>
        <div className="panel-row">
          <select aria-label="Premium days to grant" value={days} onChange={event => setDays(event.target.value)}>
            {["1", "3", "7", "30", "90"].map(value => <option key={value} value={value}>{value} {value === "1" ? "day" : "days"}</option>)}</select>
          <button className="button button-outline button-small" disabled={act.isPending}
            onClick={() => act.mutate({ path: "premium", body: { days: Number(days), note } })}><Crown size={15} /> Grant premium</button>
          {detail.plan.premium_until && !detail.plan.plus && <button className="button button-ghost button-small" disabled={act.isPending}
            onClick={() => act.mutate({ path: "premium/revoke", body: { note } })}>End premium</button>}
        </div>
        {detail.account.status === "suspended" ?
          <button className="button button-primary button-small" disabled={act.isPending} onClick={() => act.mutate({ path: "reinstate", body: { note } })}>Reinstate account</button> :
          <button className="button button-danger button-small" disabled={act.isPending}
            onClick={() => { if (window.confirm(`Suspend ${detail.account.name}? They are signed out and removed from calls now.`)) act.mutate({ path: "suspend", body: { note } }); }}>
            Suspend account</button>}
        {act.isError && <Notice error>{errorMessage(act.error)}</Notice>}
      </div>}
      {detail.communities.length > 0 && <><h3 className="admin-subhead">Communities</h3>
        <ul className="panel-list">{detail.communities.map(item => <li key={item.slug}><Link href={`/c/${item.slug}`}>{item.name}</Link>
          <span className="muted">{item.state === "banned" ? "Banned" : item.role}</span></li>)}</ul></>}
      <h3 className="admin-subhead">Reports against them</h3>
      {detail.reports.length ? <ul className="panel-list">{detail.reports.map((report, index) => <li key={index}>
        <span>{report.category.replaceAll("_", " ")} · by {report.reporter}</span><span className="muted">{date(report.created_at)}</span></li>)}</ul>
        : <p className="muted">None.</p>}
      {detail.actions.length > 0 && <><h3 className="admin-subhead">History</h3>
        <ul className="panel-list">{detail.actions.map((action, index) => <li key={index}>
          <span>{action.action.replaceAll("_", " ")}{action.note && ` · ${action.note}`}</span><span className="muted">{when(action.created_at)} · {action.by}</span></li>)}</ul></>}
    </>}
  </aside>;
}

function CommunitiesTab() {
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"" | "active" | "hidden">("");
  const list = useQuery({ queryKey: ["admin", "communities", query, status], placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api(`/admin/communities?${new URLSearchParams({ q: query.trim(), status })}`,
      z.object({ communities: z.array(communityRow) }), undefined, signal) });
  const change = useMutation({
    mutationFn: ({ slug, body }: { slug: string; body: object }) => api(`/admin/communities/${slug}`, z.unknown(), body),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ["admin"] }), client.invalidateQueries({ queryKey: ["communities"] })]),
  });
  return <>
    <div className="admin-toolbar">
      <label className="admin-search"><Search size={16} aria-hidden="true" />
        <input type="search" aria-label="Search communities" placeholder="Search communities" value={query} maxLength={60}
          onChange={event => setQuery(event.target.value)} /></label>
      <select aria-label="Community status" value={status} onChange={event => setStatus(event.target.value as typeof status)}>
        <option value="">All communities</option><option value="active">Visible</option><option value="hidden">Hidden</option></select>
    </div>
    <p className="admin-note">Hidden communities disappear from the directory and their pages return not found. Official communities show a badge.</p>
    {change.isError && <Notice error>{errorMessage(change.error)}</Notice>}
    {list.isError ? <Notice error>{errorMessage(list.error)}</Notice> : !list.data ? <Notice>Loading communities…</Notice> :
      <div className="table-scroll admin-table-wrap"><table className="admin-table">
        <thead><tr><th scope="col">Community</th><th scope="col" className="num">Members</th><th scope="col" className="num">Posts, 7 days</th>
          <th scope="col" className="num">Open reports</th><th scope="col">Owner</th><th scope="col">Actions</th></tr></thead>
        <tbody>{list.data.communities.map(item => <tr key={item.slug}>
          <td><Link href={`/c/${item.slug}`} className="row-link"><strong>{item.name}{item.official && <BadgeCheck size={14} aria-label="Official" className="ok-icon" />}</strong>
            <small>c/{item.slug} · {item.category}{item.status === "hidden" && " · hidden"}</small></Link></td>
          <td className="num">{number.format(item.member_count)}</td>
          <td className="num">{number.format(item.posts_7d)}</td>
          <td className="num">{item.open_reports ? <span className="urgent-text">{item.open_reports}</span> : <span className="muted">0</span>}</td>
          <td>{item.owner ?? <span className="muted">Trust Meet</span>}</td>
          <td><div className="row-actions">
            <button className="button button-ghost button-small" disabled={change.isPending}
              onClick={() => change.mutate({ slug: item.slug, body: { official: !item.official } })}>{item.official ? "Remove badge" : "Make official"}</button>
            <button className="button button-outline button-small" disabled={change.isPending}
              onClick={() => change.mutate({ slug: item.slug, body: { status: item.status === "hidden" ? "active" : "hidden" } })}>
              {item.status === "hidden" ? <><Eye size={14} /> Show</> : <><EyeOff size={14} /> Hide</>}</button>
          </div></td>
        </tr>)}</tbody>
      </table></div>}
  </>;
}

function Billing() {
  const data = useQuery({ queryKey: ["admin", "billing"], queryFn: ({ signal }) => api("/admin/billing", billingSchema, undefined, signal) });
  if (data.isError) return <Notice error>{errorMessage(data.error)}</Notice>;
  if (!data.data) return <Notice>Loading billing…</Notice>;
  const { subscriptions_by_status: byStatus } = data.data;
  const active = (byStatus.active ?? 0) + (byStatus.pending ?? 0);
  return <>
    {!data.data.enabled && <Notice>Payments are switched off on this deployment (ENABLE_BILLING is false), so no new purchases can happen.</Notice>}
    <div className="stat-row">
      <Stat label="Active Plus" value={number.format(active)} hint={`≈ ${rupees.format(active * data.data.plus_price_inr)} a month at ${rupees.format(data.data.plus_price_inr)}`} />
      <Stat label="Day passes, 30 days" value={rupees.format(data.data.pass_revenue_inr.last_30d)} />
      <Stat label="Day passes, all time" value={rupees.format(data.data.pass_revenue_inr.all_time)} />
      <Stat label="Cancelled or halted" value={number.format((byStatus.cancelled ?? 0) + (byStatus.halted ?? 0) + (byStatus.completed ?? 0))} />
    </div>
    <p className="admin-note">Plus amounts come from Razorpay; this page shows subscription states. Refunds and cancellations are done in the Razorpay dashboard.</p>
    <h3 className="admin-subhead">Recent subscriptions</h3>
    {data.data.subscriptions.length ? <div className="table-scroll admin-table-wrap"><table className="admin-table">
      <thead><tr><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Renews</th><th scope="col">Updated</th></tr></thead>
      <tbody>{data.data.subscriptions.map((item, index) => <tr key={index}><td>{item.email}</td>
        <td><span className={"tag " + (item.status === "active" ? "tag-ok" : "")}>{item.status}</span>{item.cancel_requested && <span className="muted"> · cancelling</span>}</td>
        <td>{date(item.renews_at)}</td><td>{when(item.updated_at)}</td></tr>)}</tbody></table></div> : <p className="muted">No subscriptions yet.</p>}
    <h3 className="admin-subhead">Recent day-pass orders</h3>
    {data.data.orders.length ? <div className="table-scroll admin-table-wrap"><table className="admin-table">
      <thead><tr><th scope="col">Account</th><th scope="col">Pass</th><th scope="col" className="num">Amount</th><th scope="col">Paid</th></tr></thead>
      <tbody>{data.data.orders.map((order, index) => <tr key={index}><td>{order.email}</td><td>{order.pass}</td>
        <td className="num">{rupees.format(order.amount_inr)}</td><td>{order.paid_at ? when(order.paid_at) : <span className="muted">Not paid</span>}</td></tr>)}</tbody>
    </table></div> : <p className="muted">No orders yet.</p>}
  </>;
}

const switches: [keyof z.infer<typeof controlsSchema>, string, string][] = [
  ["signups_open", "New sign-ups", "People can create new accounts."],
  ["matchmaking_open", "Random Connect and member matching", "People can start searching for a match."],
  ["posting_open", "Community posts and comments", "Members can write posts and comments."],
  ["lounges_open", "Community lounges", "Members can start and join lounges."],
];

function Controls() {
  const client = useQueryClient();
  const data = useQuery({ queryKey: ["admin", "settings"], queryFn: ({ signal }) => api("/admin/settings", settingsSchema, undefined, signal) });
  const [draft, setDraft] = useState<z.infer<typeof controlsSchema> | null>(null);
  useEffect(() => { if (data.data && !draft) setDraft(data.data.controls); }, [data.data, draft]);
  const save = useMutation({
    mutationFn: (value: object) => api("/admin/settings", z.object({ controls: controlsSchema }), value),
    onSuccess: result => { setDraft(result.controls); return Promise.all([client.invalidateQueries({ queryKey: ["admin"] }),
      client.invalidateQueries({ queryKey: ["site"] })]); },
  });
  if (data.isError) return <Notice error>{errorMessage(data.error)}</Notice>;
  if (!draft || !data.data) return <Notice>Loading site controls…</Notice>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.data.controls);
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(draft!);
  }
  return <form className="controls-form" onSubmit={submit}>
    <p className="admin-note">Changes apply to everyone within a few seconds, without a redeploy. Every change is recorded in the audit log.
      {data.data.updated_at && ` Last changed ${when(data.data.updated_at)} by ${data.data.updated_by ?? "an admin"}.`}</p>
    <fieldset className="control-card"><legend>Announcement banner</legend>
      <label className="field" htmlFor="announcement"><span>Message shown at the top of every page</span>
        <input id="announcement" value={draft.announcement} maxLength={200} placeholder="Leave empty to hide the banner"
          onChange={event => setDraft({ ...draft, announcement: event.target.value })} /></label>
      <div className="tone-row" role="radiogroup" aria-label="Banner style">
        {(["info", "warning"] as const).map(tone => <label key={tone} className="tone-option">
          <input type="radio" name="tone" checked={draft.announcement_tone === tone} onChange={() => setDraft({ ...draft, announcement_tone: tone })} />
          {tone === "info" ? "Information" : "Warning"}</label>)}
      </div>
      {draft.announcement && <div className={"site-banner site-banner-" + draft.announcement_tone} aria-hidden="true">{draft.announcement}</div>}
    </fieldset>
    <fieldset className="control-card"><legend>Features</legend>
      <p className="admin-note">Turn a feature off to pause it during an incident, maintenance or an abuse wave. People see a short message saying it is paused.</p>
      {switches.map(([key, label, description]) => <label key={key} className="switch-row" htmlFor={key}>
        <span><strong>{label}</strong><small>{draft[key] ? description : "Paused. People see a message saying it is paused."}</small></span>
        <input id={key} type="checkbox" role="switch" className="switch" checked={Boolean(draft[key])}
          onChange={event => setDraft({ ...draft, [key]: event.target.checked })} />
      </label>)}
    </fieldset>
    {save.isError && <Notice error>{errorMessage(save.error)}</Notice>}
    {save.isSuccess && !dirty && <Notice>Saved. Live for everyone within a few seconds.</Notice>}
    <div className="controls-actions">
      <button type="button" className="button button-ghost" disabled={!dirty || save.isPending} onClick={() => setDraft(data.data.controls)}>Discard changes</button>
      <button className="button button-primary" disabled={!dirty || save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</button>
    </div>
  </form>;
}

function Audit() {
  const data = useQuery({ queryKey: ["admin", "audit"], queryFn: ({ signal }) => api("/admin/audit", auditSchema, undefined, signal) });
  if (data.isError) return <Notice error>{errorMessage(data.error)}</Notice>;
  if (!data.data) return <Notice>Loading the audit log…</Notice>;
  if (!data.data.actions.length) return <div className="mod-empty"><History size={26} /><p>No actions recorded yet.</p></div>;
  return <div className="table-scroll admin-table-wrap"><table className="admin-table">
    <thead><tr><th scope="col">When</th><th scope="col">Action</th><th scope="col">By</th><th scope="col">Account</th><th scope="col">Details</th></tr></thead>
    <tbody>{data.data.actions.map(action => <tr key={action.id}>
      <td className="nowrap">{when(action.created_at)}</td>
      <td><span className="tag">{action.action.replaceAll("_", " ")}</span></td>
      <td>{action.by}</td>
      <td>{action.subject ? <><strong>{action.subject.name}</strong><small className="block">{action.subject.email}</small></> : <span className="muted">—</span>}</td>
      <td className="wrap">{action.note || <span className="muted">—</span>}</td>
    </tr>)}</tbody>
  </table></div>;
}
