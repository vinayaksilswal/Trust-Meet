"use strict";
// Trust Meet operator console. Served by `python -m conviya.console` on 127.0.0.1 only.
// Every value from the server is placed with textContent, never as HTML.

const main = document.getElementById("main");
const who = document.getElementById("who");
const SVG = "http://www.w3.org/2000/svg";

function h(tag, props, ...children) {
  const node = tag.startsWith("svg:") ? document.createElementNS(SVG, tag.slice(4)) : document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "class") node.setAttribute("class", value);
    else if (key in node && !tag.startsWith("svg:") && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

class ApiError extends Error {}
async function api(path, body) {
  const options = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  let response;
  try { response = await fetch(path, { credentials: "same-origin", ...options }); }
  catch { throw new ApiError("The console server is not reachable. Is it still running?"); }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !path.startsWith("/console/login")) { state.user = null; render(); throw new ApiError("Signed out."); }
  if (!response.ok) throw new ApiError(typeof data.detail === "string" ? data.detail : `Request failed (${response.status}).`);
  return data;
}

const number = new Intl.NumberFormat("en-IN");
const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const rupees2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const when = iso => iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
const date = iso => iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const words = text => String(text).replaceAll("_", " ");
const notice = (text, kind) => h("p", { class: "notice" + (kind ? " notice-" + kind : ""), role: kind === "error" ? "alert" : "status" }, text);
const tag = (text, kind) => h("span", { class: "tag" + (kind ? " tag-" + kind : "") }, text);
const pill = (ok, good = "Healthy", bad = "Problem") => h("span", { class: "pill " + (ok ? "pill-ok" : "pill-bad") }, ok ? good : bad);
const stat = (label, value, hint, alert) => h("div", { class: "stat" + (alert ? " stat-alert" : "") }, h("span", {}, label), h("strong", {}, value), hint && h("small", {}, hint));
const table = (heads, rows) => h("div", { class: "table-wrap" }, h("table", {},
  h("thead", {}, h("tr", {}, heads.map(([label, cls]) => h("th", { scope: "col", class: cls }, label)))), h("tbody", {}, rows)));

const state = { user: null, tab: null, timer: null };
const TABS = {
  admin: [["launch", "Launch"], ["overview", "Overview"], ["funnel", "Funnel"], ["experts", "Experts"], ["reports", "Reports"], ["users", "Users"], ["communities", "Communities"],
    ["billing", "Billing"], ["controls", "Site controls"], ["health", "System health"], ["audit", "Audit log"]],
  moderator: [["reports", "Reports"], ["accounts", "Accounts"], ["decisions", "Decision log"]],
};

/** Runs a view: shows loading, catches errors, and lets the view refresh itself on an interval. */
async function view(panel, loader, every) {
  clearInterval(state.timer);
  const run = async first => {
    if (first) panel.replaceChildren(notice("Loading…"));
    try { const content = await loader(); if (panel.isConnected) panel.replaceChildren(...[content].flat()); }
    catch (error) { if (first || !(error instanceof ApiError)) panel.replaceChildren(notice(error.message, "error")); }
  };
  await run(true);
  if (every) state.timer = setInterval(() => document.visibilityState === "visible" && !panel.contains(document.activeElement) && run(false), every);
}

async function boot() {
  try { state.user = await api("/console/session"); } catch { state.user = null; }
  render();
}

function render() {
  clearInterval(state.timer);
  who.replaceChildren();
  if (!state.user) return renderLogin();
  const { user } = state;
  who.append(h("span", { class: "env" }, user.environment), h("span", { class: "email" }, `${user.email} · ${user.role}`),
    h("button", { class: "button button-outline button-small", onClick: async () => { await api("/console/logout", {}); state.user = null; render(); } }, "Sign out"));
  const tabs = TABS[user.role] || TABS.moderator;
  const wanted = location.hash.slice(1);
  state.tab = tabs.some(([key]) => key === wanted) ? wanted : tabs[0][0];
  const panel = h("div", { role: "tabpanel", id: "panel" });
  const bar = h("div", { class: "tabs", role: "tablist", "aria-label": "Console sections" }, tabs.map(([key, label]) =>
    h("button", { role: "tab", "aria-selected": String(state.tab === key), "aria-controls": "panel", onClick: () => { history.replaceState(null, "", "#" + key); render(); } }, label)));
  main.replaceChildren(h("p", { class: "note" }, `Managing ${user.site}. This console runs only on this computer.`), bar, panel);
  VIEWS[state.tab](panel);
}

function renderLogin() {
  const error = h("div", { "aria-live": "polite" });
  const email = h("input", { type: "email", id: "email", autocomplete: "username", required: true, maxLength: 254 });
  const password = h("input", { type: "password", id: "password", autocomplete: "current-password", required: true, minLength: 12, maxLength: 128 });
  const submit = h("button", { class: "button button-primary" }, "Sign in");
  main.replaceChildren(h("form", { class: "login", onSubmit: async event => {
    event.preventDefault();
    submit.disabled = true;
    error.replaceChildren();
    try { await api("/console/login", { email: email.value, password: password.value }); await boot(); }
    catch (err) { error.replaceChildren(notice(err.message, "error")); submit.disabled = false; }
  } }, h("h1", {}, "Staff sign in"), h("p", { class: "muted" }, "Use your Trust Meet account. Only admins and moderators can sign in."),
    h("label", { class: "field", for: "email" }, "Email address", email), h("label", { class: "field", for: "password" }, "Password", password), error, submit));
  email.focus();
}

// ---------- Overview ----------
const CHARTS = [["signups", "Sign-ups"], ["verified", "Verified 18+"], ["calls", "Calls started"], ["posts", "Community posts"],
  ["community_joins", "Community joins"], ["pass_revenue_inr", "Day-pass revenue", value => rupees.format(value)]];
let trendDays = 30;

function overview(panel) {
  view(panel, async () => {
    const [data, health] = await Promise.all([api("/admin/overview"), api("/admin/health").catch(() => null)]);
    const { users, activity, communities, growth, revenue, safety } = data;
    const group = (title, ...stats) => h("div", { class: "stat-group" }, h("h3", {}, title), stats);
    const trends = h("div", {});
    const range = h("div", { class: "segmented", role: "group", "aria-label": "Time range" }, [7, 30, 90].map(days =>
      h("button", { "aria-pressed": String(trendDays === days), onClick: event => {
        trendDays = days;
        range.querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button === event.currentTarget)));
        loadTrends(trends);
      } }, `${days} days`)));
    loadTrends(trends);
    return [
      health && !health.ok && h("button", { class: "alert", onClick: () => { history.replaceState(null, "", "#health"); render(); } },
        h("strong", {}, "A system check is failing."), " Live calls or other features may be down. Open System health."),
      h("section", { class: "section" }, h("h2", { class: "sr-only" }, "Key numbers"), h("div", { class: "stat-groups" },
        group("People", stat("Accounts", number.format(users.total), `${number.format(users.verified)} verified 18+`),
          stat("New in 24 hours", number.format(users.new_24h), `${number.format(users.new_7d)} in 7 days`),
          stat("Online now", activity.online_now === null ? "—" : number.format(activity.online_now), `${users.suspended} suspended`)),
        group("Activity", stat("Calls in 24 hours", number.format(activity.calls_24h), `${activity.active_calls} active now`),
          stat("Average call", activity.avg_call_minutes_7d === null ? "—" : `${activity.avg_call_minutes_7d} min`, "Last 7 days"),
          stat("Live lounges", number.format(activity.live_lounges), `${activity.open_private_rooms} private rooms open`)),
        group("Communities", stat("Communities", number.format(communities.total), `${number.format(communities.joins_7d)} joins in 7 days`),
          stat("Posts in 24 hours", number.format(communities.posts_24h), `${number.format(communities.comments_24h)} comments`),
          stat("From invites", growth.invited_share_7d === null ? "—" : `${Math.round(growth.invited_share_7d * 100)}%`, `${growth.invites_claimed_7d} invited sign-ups in 7 days`)),
        group("Revenue", stat("Plus subscribers", number.format(revenue.active_plus), `≈ ${rupees.format(revenue.estimated_mrr_inr)} a month`),
          stat("Day passes, 30 days", rupees.format(revenue.pass_revenue_30d_inr), `${revenue.passes_30d} sold`),
          stat("Premium active", number.format(revenue.premium_active), "Passes, grants and invites")),
        group("Safety", stat("Open reports", number.format(safety.open_reports), safety.urgent_reports ? `${safety.urgent_reports} urgent` : "None urgent", safety.urgent_reports > 0),
          stat("Moderation actions", number.format(safety.actions_24h), "Last 24 hours")))),
      h("section", { class: "section" }, h("div", { class: "section-head" }, h("h2", {}, "Daily trends"), range),
        h("p", { class: "note" }, "Days are in India Standard Time. Hover a column for the exact figure, or open Show data for a table."), trends),
    ];
  }, 30000);
}

// ---------- Funnel ----------
let funnelDays = 30;
let funnelSource = "";
const percent = share => share === null || share === undefined ? "—" : `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;

// The CSP blocks style attributes, so widths are set through the CSSOM instead.
function bar(width) {
  const node = h("div", { class: "funnel-bar" });
  node.style.width = `${width}%`;
  return node;
}

function funnelTab(panel) {
  view(panel, async () => {
    const data = await api(`/admin/funnel?${new URLSearchParams({ days: funnelDays, source: funnelSource })}`);
    const steps = data.steps;
    const top = Math.max(steps[0].count, 1);
    // The biggest relative drop between two neighbouring steps, after the first.
    let worst = null;
    steps.forEach(step => { if (step.of_base !== null && (!worst || step.of_base < worst.of_base)) worst = step; });
    const range = h("div", { class: "segmented", role: "group", "aria-label": "Sign-up period" }, [7, 30, 90].map(days =>
      h("button", { "aria-pressed": String(funnelDays === days), onClick: () => { funnelDays = days; funnelTab(panel); } }, `${days} days`)));
    const names = [...new Set([funnelSource, ...data.sources.map(item => item.source)].filter(Boolean))];
    const pick = h("select", { "aria-label": "Ad source", onChange: event => { funnelSource = event.target.value; funnelTab(panel); } },
      h("option", { value: "", selected: !funnelSource }, "All sources"),
      names.map(name => h("option", { value: name, selected: funnelSource === name }, name === "direct" ? "Direct (no ad tag)" : name)));
    return [
      h("section", { class: "section" },
        h("div", { class: "section-head" }, h("h2", {}, "From sign-up to payment"), h("div", { class: "inline" }, pick, range)),
        h("p", { class: "note" }, `People who created an account in the last ${funnelDays} days${funnelSource ? ` from “${funnelSource}”` : ""}, and how many of them reached each step so far.`),
        steps[0].count === 0 ? notice("No sign-ups in this period yet.") : [
          worst && worst.of_base < 1 && h("p", { class: "notice notice-warn", role: "status" },
            `Biggest drop: of people who “${worst.base_label.toLowerCase()}”, only ${percent(worst.of_base)} go on to “${worst.label.toLowerCase()}”. Improving this step helps sales most.`),
          h("ol", { class: "funnel" }, steps.map(step => h("li", { class: "funnel-step" + (worst && step.key === worst.key ? " funnel-worst" : "") },
            h("div", { class: "funnel-label" }, h("strong", {}, step.label), h("span", {}, number.format(step.count))),
            h("div", { class: "funnel-track", "aria-hidden": "true" }, bar(Math.max(step.count / top * 100, step.count ? 1 : 0))),
            h("div", { class: "funnel-rates" }, h("span", {}, `${percent(step.of_signups)} of sign-ups`),
              step.base && h("span", {}, `${percent(step.of_base)} of “${step.base_label.toLowerCase()}”`))))),
        ]),
      h("section", { class: "section" }, h("h2", {}, "Sign-ups by ad source"),
        h("p", { class: "note" }, "From the utm_source tag on the link people first arrived by. Tag every ad link, for example ?utm_source=facebook&utm_medium=paid&utm_campaign=launch."),
        data.sources.length ? table([["Source"], ["Sign-ups", "num"], ["Paid", "num"], ["Paid rate", "num"]], data.sources.map(item => h("tr", {},
          h("td", {}, item.source === "direct" ? "Direct (no ad tag)" : item.source), h("td", { class: "num" }, number.format(item.signups)),
          h("td", { class: "num" }, number.format(item.paid)), h("td", { class: "num" }, percent(item.paid_rate)))))
          : h("div", { class: "empty" }, "No sign-ups in this period yet.")),
      h("section", { class: "section" }, h("h2", {}, "How each step is counted"), h("ul", { class: "note" },
        h("li", {}, "Confirmed 18+: completed the date-of-birth check."),
        h("li", {}, "Had a first call: took part in at least one connected random call, private room or lounge."),
        h("li", {}, "Came back another day: had calls on two or more different days (India time)."),
        h("li", {}, "Saw the paid offer: opened the premium filters offer or the plans page while signed in."),
        h("li", {}, "Opened checkout: started a day-pass, Plus or wallet top-up payment. Paid: completed one."))),
    ];
  });
}

async function loadTrends(target) {
  try {
    const data = await api(`/admin/timeseries?days=${trendDays}`);
    target.replaceChildren(h("div", { class: "chart-grid" }, CHARTS.map(([key, title, format]) => columnChart(title, data.days, data.series[key] || [], format))));
  } catch (error) { target.replaceChildren(notice(error.message, "error")); }
}

/** Single-series column chart: 4px rounded data-end, recessive grid, hover tooltip and a table view. */
function columnChart(title, days, values, format = value => number.format(value)) {
  const HEIGHT = 150, PAD = { top: 10, right: 8, bottom: 22, left: 40 };
  const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const day = iso => new Date(iso + "T00:00:00Z");
  const total = values.reduce((sum, value) => sum + value, 0);
  const peak = Math.max(...values, 0);
  let max = 4;
  if (peak > 4) {
    const magnitude = 10 ** Math.floor(Math.log10(peak));
    const step = [1, 2, 2.5, 5, 10].find(multiple => multiple * magnitude >= peak / 2) * magnitude;
    max = Math.ceil(peak / step) * step;
  }
  const frame = h("div", { class: "chart-frame" });
  const draw = width => {
    const plot = Math.max(0, width - PAD.left - PAD.right), base = HEIGHT - PAD.bottom;
    const band = values.length ? plot / values.length : 0, bar = Math.max(2, Math.min(24, band - 2));
    const y = value => base - (value / max) * (base - PAD.top);
    const svg = h("svg:svg", { width, height: HEIGHT, role: "img", "aria-label": `${title}: ${format(total)} over ${values.length} days` });
    for (const tick of [0, max / 2, max]) {
      svg.append(h("svg:line", { x1: PAD.left, x2: width - PAD.right, y1: y(tick), y2: y(tick), class: "chart-gridline" }),
        h("svg:text", { x: PAD.left - 6, y: y(tick), dy: "0.32em", "text-anchor": "end", class: "chart-axis" }, max >= 10000 ? compact.format(tick) : number.format(tick)));
    }
    const tip = h("div", { class: "chart-tip", hidden: true });
    const bars = [];
    const labelled = new Set([0, Math.floor((values.length - 1) / 2), values.length - 1]);
    values.forEach((value, index) => {
      const x = PAD.left + index * band + (band - bar) / 2;
      if (value > 0) {
        const top = y(value), r = Math.min(4, bar / 2, base - top);
        const path = h("svg:path", { d: `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + bar - r}Q${x + bar},${top} ${x + bar},${top + r}V${base}Z`, fill: "var(--mark)" });
        svg.append(path);
        bars[index] = path;
      }
      if (labelled.has(index)) svg.append(h("svg:text", { x: x + bar / 2, y: HEIGHT - 6, class: "chart-axis",
        "text-anchor": index === 0 ? "start" : index === values.length - 1 ? "end" : "middle" }, short.format(day(days[index]))));
      svg.append(h("svg:rect", { x: PAD.left + index * band, y: PAD.top, width: band, height: base - PAD.top, fill: "transparent", onMouseEnter: () => {
        bars.forEach((path, other) => path && path.setAttribute("opacity", other === index ? "1" : "0.45"));
        tip.replaceChildren(h("span", {}, long.format(day(days[index]))), h("strong", {}, format(value)));
        tip.style.left = Math.min(Math.max(PAD.left + index * band + band / 2, 70), width - 70) + "px";
        tip.style.top = Math.max(y(value) - 8, 0) + "px";
        tip.hidden = false;
      } }));
    });
    frame.onmouseleave = () => { tip.hidden = true; bars.forEach(path => path && path.setAttribute("opacity", "1")); };
    frame.replaceChildren(svg, tip);
  };
  new ResizeObserver(([entry]) => { const width = Math.floor(entry.contentRect.width); if (width > 0 && width !== frame._width) { frame._width = width; draw(width); } }).observe(frame);
  return h("figure", { class: "chart-card" }, h("figcaption", {}, h("span", {}, title), h("strong", {}, format(total))), frame,
    h("details", { class: "chart-table" }, h("summary", {}, "Show data"), h("div", { class: "scroll" },
      h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Day"), h("th", { scope: "col", class: "num" }, title))),
        h("tbody", {}, days.map((label, index) => h("tr", {}, h("td", {}, long.format(day(label))), h("td", { class: "num" }, format(values[index])))))))));
}

// ---------- Reports (moderation queue) ----------
const CATEGORY = { harassment: "Harassment", sexual_content: "Sexual content", scam: "Scam", threat: "Threat", underage: "Suspected minor", other: "Other" };
let reportState = "open";

function reports(panel) {
  view(panel, async () => {
    const [stats, list] = await Promise.all([api("/moderation/overview"), api(`/moderation/reports?state=${reportState}`)]);
    const toggle = h("div", { class: "segmented", role: "group", "aria-label": "Report state" }, [["open", "Queue"], ["closed", "Reviewed"]].map(([key, label]) =>
      h("button", { "aria-pressed": String(reportState === key), onClick: () => { reportState = key; reports(panel); } }, label)));
    return [
      h("div", { class: "stat-row" }, stat("Open reports", stats.open_reports), stat("Urgent", stats.urgent_reports, null, stats.urgent_reports > 0),
        stat("Reports in 24 h", stats.reports_24h), stat("Decisions in 24 h", stats.actions_24h),
        stat("Suspended accounts", stats.suspended_accounts), stat("Live calls", stats.active_calls)),
      h("div", { class: "section-head" }, h("h2", {}, reportState === "open" ? "Report queue" : "Reviewed reports"), toggle),
      list.reports.length ? h("ul", { class: "reports" }, list.reports.map(item => reportCard(item, panel)))
        : h("div", { class: "empty" }, reportState === "open" ? "The queue is clear." : "No reviewed reports yet."),
    ];
  }, reportState === "open" ? 15000 : 0);
}

function reportCard(item, panel) {
  const content = item.kind === "post" || item.kind === "comment";
  const where = item.kind === "room" ? `Private room “${item.room}”` : content ? `Community ${item.kind}${item.community ? ` in ${item.community}` : ""}` : "Random chat";
  const note = h("input", { "aria-label": "Decision note", placeholder: "Note for the audit log (optional)", maxLength: 500 });
  const error = h("div", { "aria-live": "polite" });
  const decide = async (action, button) => {
    if (action === "suspend" && !confirm(`Suspend ${item.subject.name}? They are signed out and removed from calls now.`)) return;
    button.disabled = true;
    try { await api(`/moderation/reports/${encodeURIComponent(item.ref)}`, { action, note: note.value }); reports(panel); }
    catch (err) { error.replaceChildren(notice(err.message, "error")); button.disabled = false; }
  };
  const person = (role, someone, extra) => h("div", {}, h("span", { class: "role" }, role), h("strong", {}, someone.name), h("small", {}, someone.email), extra);
  return h("li", { class: "report" + (item.urgent ? " urgent" : "") },
    h("div", { class: "report-head" }, tag(CATEGORY[item.category] || words(item.category), item.urgent ? "bad" : null),
      h("span", { class: "report-meta" }, `${where} · ${when(item.created_at)}`),
      reportState === "closed" && h("span", { class: "report-meta" }, `${item.state === "actioned" ? (content ? "Actioned" : "Suspended") : "Dismissed"}${item.reviewed_at ? " · " + when(item.reviewed_at) : ""}`)),
    content && h("blockquote", { class: "quote" }, item.content || "This content was already removed."),
    h("div", { class: "people" },
      person(item.kind === "room" ? "Room host" : content ? "Author" : "Reported", item.subject, [
        item.subject.status === "suspended" && tag("Suspended", "bad"),
        item.subject_reporters > 1 && h("span", { class: "count" }, `Reported by ${item.subject_reporters} people`)]),
      person("Reported by", item.reporter)),
    reportState === "open" && h("div", { class: "decide" }, note,
      h("button", { class: "button button-outline", onClick: event => decide("dismiss", event.currentTarget) }, "Dismiss"),
      content && h("button", { class: "button button-outline", onClick: event => decide("remove", event.currentTarget) }, `Remove ${item.kind}`),
      h("button", { class: "button button-danger", disabled: item.subject.status === "suspended", onClick: event => decide("suspend", event.currentTarget) }, "Suspend")),
    error);
}

// ---------- Accounts (moderators) ----------
function accounts(panel) {
  clearInterval(state.timer);
  const results = h("div", {});
  const query = h("input", { type: "search", "aria-label": "Search accounts", placeholder: "Search by email or display name", minLength: 2, maxLength: 254 });
  const search = async () => {
    if (query.value.trim().length < 2) return;
    results.replaceChildren(notice("Searching…"));
    try {
      const { accounts: found } = await api(`/moderation/accounts?q=${encodeURIComponent(query.value.trim())}`);
      results.replaceChildren(found.length ? table([["Account"], ["Joined"], ["Reports", "num"], ["Status"], ["Action"]], found.map(user => h("tr", {},
        h("td", {}, h("strong", {}, user.name), h("small", {}, user.email)), h("td", {}, date(user.created_at)), h("td", { class: "num" }, user.reports),
        h("td", {}, user.staff ? tag("Staff") : user.status === "suspended" ? tag("Suspended", "bad") : tag("Active", "ok")),
        h("td", {}, !user.staff && h("button", { class: "button button-small " + (user.status === "suspended" ? "button-outline" : "button-danger"), onClick: async () => {
          const verb = user.status === "suspended" ? "reinstate" : "suspend";
          if (verb === "suspend" && !confirm(`Suspend ${user.name}?`)) return;
          try { await api(`/moderation/accounts/${user.id}/${verb}`, { note: "" }); search(); } catch (err) { results.prepend(notice(err.message, "error")); }
        } }, user.status === "suspended" ? "Reinstate" : "Suspend")))))
        : h("div", { class: "empty" }, "No accounts match."));
    } catch (err) { results.replaceChildren(notice(err.message, "error")); }
  };
  panel.replaceChildren(h("form", { class: "toolbar", onSubmit: event => { event.preventDefault(); search(); } }, query,
    h("button", { class: "button button-primary" }, "Search")), results);
  query.focus();
}

function decisions(panel) {
  view(panel, async () => {
    const { actions } = await api("/moderation/actions");
    if (!actions.length) return h("div", { class: "empty" }, "No decisions recorded yet.");
    return table([["When"], ["Moderator"], ["Decision"], ["Account"], ["Note"]], actions.map(item => h("tr", {},
      h("td", { class: "nowrap" }, when(item.created_at)), h("td", {}, item.moderator), h("td", {}, tag(words(item.action))),
      h("td", {}, item.subject ? [h("strong", {}, item.subject.name), h("small", {}, item.subject.email)] : "—"),
      h("td", { class: "wrap" }, item.note || "—"))));
  });
}

// ---------- Users (admins) ----------
const userFilter = { q: "", status: "", page: 0, selected: null };

function users(panel) {
  clearInterval(state.timer);
  const list = h("div", {});
  const side = h("div", {});
  const split = h("div", { class: "split" }, h("div", { class: "shrink" }, toolbar(), list), side);
  function toolbar() {
    const query = h("input", { type: "search", "aria-label": "Search by email or name", placeholder: "Search by email or name", value: userFilter.q, maxLength: 254 });
    const status = h("select", { "aria-label": "Account status", onChange: () => { userFilter.status = status.value; userFilter.page = 0; load(); } },
      [["", "All accounts"], ["active", "Active"], ["suspended", "Suspended"]].map(([value, label]) => h("option", { value, selected: userFilter.status === value }, label)));
    return h("form", { class: "toolbar", onSubmit: event => { event.preventDefault(); userFilter.q = query.value.trim(); userFilter.page = 0; load(); } },
      query, status, h("button", { class: "button button-primary button-small" }, "Search"));
  }
  async function load() {
    list.replaceChildren(notice("Loading accounts…"));
    try {
      const data = await api(`/admin/users?${new URLSearchParams({ q: userFilter.q, status: userFilter.status, page: String(userFilter.page) })}`);
      list.replaceChildren(
        data.users.length ? table([["Account"], ["Status"], ["18+"], ["Plan"], ["Reports", "num"], ["Joined"]], data.users.map(user => h("tr", { class: userFilter.selected === user.id ? "selected" : null },
          h("td", {}, h("button", { class: "row-link", onClick: () => { userFilter.selected = user.id; load(); detail(); } }, h("strong", {}, user.name), h("small", {}, user.email))),
          h("td", {}, user.status === "suspended" ? tag("Suspended", "bad") : tag("Active", "ok")),
          h("td", {}, user.verified ? tag("Yes", "ok") : h("span", { class: "muted" }, "No")),
          h("td", {}, user.plan === "plus" ? tag("Plus", "plus") : user.plan === "pass" ? tag("Pass") : h("span", { class: "muted" }, "Free")),
          h("td", { class: "num" }, user.reports), h("td", {}, date(user.created_at)))))
          : h("div", { class: "empty" }, "No accounts match."),
        h("div", { class: "pager" },
          h("button", { class: "button button-outline button-small", disabled: userFilter.page === 0, onClick: () => { userFilter.page--; load(); } }, "Previous"),
          h("span", {}, `Page ${userFilter.page + 1}`),
          h("button", { class: "button button-outline button-small", disabled: !data.more, onClick: () => { userFilter.page++; load(); } }, "Next")));
    } catch (err) { list.replaceChildren(notice(err.message, "error")); }
  }
  async function detail() {
    const id = userFilter.selected;
    split.classList.toggle("open", Boolean(id));
    if (!id) return side.replaceChildren();
    const box = h("aside", { class: "panel", "aria-label": "Account details" }, notice("Loading account…"));
    side.replaceChildren(box);
    try {
      const d = await api(`/admin/users/${id}`);
      const note = h("input", { maxLength: 400, placeholder: "Optional", id: "audit-note" });
      const days = h("select", { "aria-label": "Premium days to grant" }, ["1", "3", "7", "30", "90"].map(value => h("option", { value, selected: value === "3" }, `${value} ${value === "1" ? "day" : "days"}`)));
      const error = h("div", { "aria-live": "polite" });
      const walletAmount = h("input", { type: "number", step: "1", min: "-100000", max: "100000", placeholder: "₹ e.g. 100 or -100", "aria-label": "Wallet change in rupees", class: "shrink" });
      const act = async (path, body, button) => {
        button.disabled = true;
        try { await api(`/admin/users/${id}/${path}`, body); load(); detail(); }
        catch (err) { error.replaceChildren(notice(err.message, "error")); button.disabled = false; }
      };
      const a = d.account;
      box.replaceChildren(
        h("button", { class: "panel-close", "aria-label": "Close account details", onClick: () => { userFilter.selected = null; load(); detail(); } }, "×"),
        h("h2", {}, a.name), h("p", { class: "panel-sub" }, a.email),
        h("div", { class: "tags" }, a.status === "suspended" ? tag("Suspended", "bad") : tag("Active", "ok"),
          d.eligibility.verified && tag("18+ verified", "ok"), d.plan.plus && tag("Plus", "plus"), a.staff_role && tag("Staff: " + a.staff_role)),
        h("dl", { class: "facts" }, [["Joined", date(a.created_at)], ["Premium until", d.plan.premium_until ? when(d.plan.premium_until) : "—"],
          ["Calls", d.activity.calls], ["Posts / comments", `${d.activity.posts} / ${d.activity.comments}`],
          ["Invited", d.activity.invited], ["Invited by", d.activity.invited_by || "—"], ["Wallet", rupees2.format(d.wallet_inr)]].map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, value)))),
        a.staff_role ? h("p", { class: "note" }, "Staff accounts are managed from the operator CLI.") : h("div", { class: "actions-box" },
          h("label", { class: "field", for: "audit-note" }, "Note for the audit log", note),
          h("div", { class: "inline" }, days,
            h("button", { class: "button button-outline button-small", onClick: event => act("premium", { days: Number(days.value), note: note.value }, event.currentTarget) }, "Grant premium"),
            d.plan.premium_until && !d.plan.plus && h("button", { class: "button button-ghost button-small", onClick: event => act("premium/revoke", { note: note.value }, event.currentTarget) }, "End premium")),
          h("div", { class: "inline" }, walletAmount,
            h("button", { class: "button button-outline button-small", onClick: event => {
              const amount = Number(walletAmount.value);
              if (!Number.isInteger(amount) || amount === 0) { error.replaceChildren(notice("Enter whole rupees, negative to take money out.", "error")); return; }
              if (note.value.trim().length < 3) { error.replaceChildren(notice("Write a note for the audit log, such as the reason.", "error")); return; }
              if (confirm(`${amount > 0 ? "Add" : "Take"} ${rupees.format(Math.abs(amount))} ${amount > 0 ? "to" : "from"} ${a.name}'s wallet?`))
                act("wallet", { amount_inr: amount, note: note.value }, event.currentTarget);
            } }, "Adjust wallet")),
          a.status === "suspended"
            ? h("button", { class: "button button-primary button-small", onClick: event => act("reinstate", { note: note.value }, event.currentTarget) }, "Reinstate account")
            : h("button", { class: "button button-danger button-small", onClick: event => confirm(`Suspend ${a.name}? They are signed out and removed from calls now.`) && act("suspend", { note: note.value }, event.currentTarget) }, "Suspend account"),
          error),
        d.communities.length > 0 && [h("h3", { class: "subhead" }, "Communities"), h("ul", { class: "list" }, d.communities.map(item =>
          h("li", {}, h("span", {}, item.name), h("span", { class: "muted" }, item.state === "banned" ? "Banned" : item.role))))],
        h("h3", { class: "subhead" }, "Reports against them"),
        d.reports.length ? h("ul", { class: "list" }, d.reports.map(report => h("li", {}, h("span", {}, `${words(report.category)} · by ${report.reporter}`), h("span", { class: "muted" }, date(report.created_at)))))
          : h("p", { class: "muted" }, "None."),
        d.actions.length > 0 && [h("h3", { class: "subhead" }, "History"), h("ul", { class: "list" }, d.actions.map(action =>
          h("li", {}, h("span", {}, words(action.action) + (action.note ? ` · ${action.note}` : "")), h("span", { class: "muted" }, `${when(action.created_at)} · ${action.by}`))))]);
    } catch (err) { box.replaceChildren(notice(err.message, "error")); }
  }
  panel.replaceChildren(split);
  load();
  detail();
}

// ---------- Launch readiness ----------
function launchTab(panel) {
  view(panel, async () => {
    const d = await api("/admin/launch");
    const mark = item => item.ok ? tag("Ready", "ok") : item.blocking ? tag("Blocks launch", "bad") : tag("Recommended", "plus");
    return [
      d.ready ? notice(`Ready for paid traffic. Every required check passes on ${d.site}.`)
        : notice(`${d.blockers} thing${d.blockers === 1 ? "" : "s"} must be fixed on ${d.site} before you spend on ads.`, "warn"),
      h("ol", { class: "checklist" }, d.checks.map(item => h("li", { class: item.ok ? "done" : "" },
        h("div", { class: "section-head" }, h("strong", {}, item.label), mark(item)),
        h("p", { class: "muted" }, item.detail),
        item.fix && h("p", {}, item.fix)))),
      h("p", { class: "note" }, `Checked ${when(d.checked_at)} by visiting the live site from this computer. Refresh this tab after each change. Setup steps are in docs/LAUNCH_PLAYBOOK.md.`),
    ];
  });
}

// ---------- Experts ----------
let expertStatus = "";
function expertsTab(panel) {
  clearInterval(state.timer);
  const list = h("div", {});
  const status = h("select", { "aria-label": "Expert status" }, [["", "All experts"], ["pending", "Waiting for review"], ["approved", "Approved"], ["rejected", "Rejected"], ["suspended", "Suspended"]].map(([value, label]) =>
    h("option", { value, selected: expertStatus === value }, label)));
  async function load() {
    expertStatus = status.value;
    try {
      const d = await api(`/admin/experts?status=${expertStatus}`);
      const s = d.summary;
      const summary = h("div", { class: "stat-row" },
        stat("Waiting for review", number.format(s.pending), `${number.format(s.approved)} approved`, s.pending > 0),
        stat("Calls open now", number.format(s.open_calls)),
        stat("Call revenue", rupees2.format(s.call_revenue_inr), `${number.format(s.minutes)} minutes · Trust Meet kept ${rupees2.format(s.platform_fee_inr)}`),
        stat("Owed to experts", rupees2.format(s.owed_inr), s.payout_requests ? `${number.format(s.payout_requests)} asked to be paid` : "Pay by UPI, then record it below", s.payout_requests > 0),
        stat("Wallet top-ups", rupees2.format(s.topups_inr), "All paid top-ups"));
      const rows = d.experts.map(item => {
        const note = h("input", { maxLength: 400, placeholder: "Note (shown to the expert if rejected)", "aria-label": `Review note for ${item.name}` });
        const amount = h("input", { type: "number", min: "1", step: "1", placeholder: "₹", value: item.payout_requested_at ? String(Math.floor(item.owed_inr)) : "", "aria-label": `Payout amount for ${item.name}`, class: "shrink" });
        const reference = h("input", { maxLength: 80, placeholder: "UPI reference", "aria-label": `Payout reference for ${item.name}` });
        const error = h("div", { "aria-live": "polite" });
        const act = async (path, body, button) => {
          button.disabled = true;
          try { await api(`/admin/experts/${item.id}/${path}`, body); load(); }
          catch (err) { error.replaceChildren(notice(err.message, "error")); button.disabled = false; }
        };
        const decide = decision => event => act("review", { decision, note: note.value }, event.currentTarget);
        return h("article", { class: "card expert-card" },
          h("div", { class: "section-head" },
            h("div", {}, h("h3", {}, item.name), h("p", { class: "muted" }, `${item.headline} · ${item.category_label} · ${item.email}`)),
            h("div", { class: "tags" },
              tag({ pending: "Waiting for review", approved: "Approved", rejected: "Rejected", suspended: "Suspended" }[item.status], { approved: "ok", pending: "plus", rejected: "bad", suspended: "bad" }[item.status]),
              item.online && tag("Online", "ok"), item.payout_requested_at && tag(`Payout asked ${date(item.payout_requested_at)}`, "plus"), item.reports > 0 && tag(`${item.reports} report${item.reports === 1 ? "" : "s"}`, "bad"))),
          h("dl", { class: "facts" }, [["Rate", `${rupees.format(item.rate_inr)}/min`], ["Experience", `${item.experience_years} years`],
            ["Languages", item.languages.join(", ")], ["Applied", date(item.created_at)], ["Minutes taken", number.format(item.minutes_total)],
            ["Rating", item.rating ? `${item.rating} ★ (${item.ratings})` : "—"], ["Earned", rupees2.format(item.earned_inr)],
            ["Paid out", rupees2.format(item.paid_out_inr)], ["Owed", rupees2.format(item.owed_inr)], ["Payout UPI", item.payout_upi]]
            .map(([term, value]) => h("div", {}, h("dt", {}, term), h("dd", {}, value)))),
          h("details", {}, h("summary", {}, "About and qualifications"),
            h("p", { class: "prewrap" }, item.bio), h("h4", {}, "Qualifications (check these before approving)"), h("p", { class: "prewrap" }, item.qualifications)),
          item.review_note && h("p", { class: "note" }, `Last note: ${item.review_note}`),
          h("div", { class: "actions-box" },
            note,
            h("div", { class: "row-actions" },
              item.status !== "approved" && h("button", { class: "button button-primary button-small", onClick: decide("approve") }, "Approve"),
              item.status === "pending" && h("button", { class: "button button-outline button-small", onClick: decide("reject") }, "Reject"),
              item.status === "approved" && h("button", { class: "button button-danger button-small", onClick: event => confirm(`Suspend ${item.name}? They disappear from the directory.`) && decide("suspend")(event) }, "Suspend")),
            item.owed_inr > 0 && h("div", { class: "inline" }, amount, reference,
              h("button", { class: "button button-outline button-small", onClick: event => {
                const value = Number(amount.value);
                if (!Number.isInteger(value) || value < 1) { error.replaceChildren(notice("Enter the payout in whole rupees.", "error")); return; }
                if (confirm(`Record a payout of ${rupees.format(value)} to ${item.name} (${item.payout_upi})?`))
                  act("payout", { amount_inr: value, reference: reference.value }, event.currentTarget);
              } }, "Record payout")),
            error));
      });
      list.replaceChildren(summary, rows.length ? h("div", { class: "card-list" }, rows) : h("div", { class: "empty" }, "No experts match."));
    } catch (err) { list.replaceChildren(notice(err.message, "error")); }
  }
  status.addEventListener("change", load);
  panel.replaceChildren(h("div", { class: "toolbar" }, status),
    h("p", { class: "note" }, "Approve only after checking qualifications, especially for healthcare, legal and finance. Payouts are sent outside Trust Meet (UPI from the business account); record each one here so the amount owed stays right."), list);
  list.append(notice("Loading experts…"));
  load();
}

// ---------- Communities ----------
const communityFilter = { q: "", status: "" };

function communitiesTab(panel) {
  clearInterval(state.timer);
  const list = h("div", {});
  const query = h("input", { type: "search", "aria-label": "Search communities", placeholder: "Search communities", value: communityFilter.q, maxLength: 60 });
  const status = h("select", { "aria-label": "Community status" }, [["", "All communities"], ["active", "Visible"], ["hidden", "Hidden"]].map(([value, label]) =>
    h("option", { value, selected: communityFilter.status === value }, label)));
  async function load() {
    communityFilter.q = query.value.trim(); communityFilter.status = status.value;
    try {
      const { communities } = await api(`/admin/communities?${new URLSearchParams(communityFilter)}`);
      const change = async (slug, body, button) => {
        button.disabled = true;
        try { await api(`/admin/communities/${slug}`, body); load(); } catch (err) { list.prepend(notice(err.message, "error")); button.disabled = false; }
      };
      list.replaceChildren(communities.length ? table([["Community"], ["Members", "num"], ["Posts, 7 days", "num"], ["Open reports", "num"], ["Owner"], ["Actions"]],
        communities.map(item => h("tr", {},
          h("td", {}, h("strong", {}, item.name, item.official ? " ✓" : ""), h("small", {}, `c/${item.slug} · ${item.category}${item.status === "hidden" ? " · hidden" : ""}`)),
          h("td", { class: "num" }, number.format(item.member_count)), h("td", { class: "num" }, number.format(item.posts_7d)),
          h("td", { class: "num" }, item.open_reports ? tag(String(item.open_reports), "bad") : "0"),
          h("td", {}, item.owner || h("span", { class: "muted" }, "Trust Meet")),
          h("td", {}, h("div", { class: "row-actions" },
            h("button", { class: "button button-ghost button-small", onClick: event => change(item.slug, { official: !item.official }, event.currentTarget) }, item.official ? "Remove badge" : "Make official"),
            h("button", { class: "button button-outline button-small", onClick: event => change(item.slug, { status: item.status === "hidden" ? "active" : "hidden" }, event.currentTarget) }, item.status === "hidden" ? "Show" : "Hide"))))))
        : h("div", { class: "empty" }, "No communities match."));
    } catch (err) { list.replaceChildren(notice(err.message, "error")); }
  }
  let typing;
  query.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(load, 250); });
  status.addEventListener("change", load);
  panel.replaceChildren(h("div", { class: "toolbar" }, query, status),
    h("p", { class: "note" }, "Hidden communities disappear from the directory and their pages return not found. Official communities show a badge."), list);
  list.append(notice("Loading communities…"));
  load();
}

// ---------- Billing ----------
function billing(panel) {
  view(panel, async () => {
    const d = await api("/admin/billing");
    const by = d.subscriptions_by_status;
    const active = (by.active || 0) + (by.pending || 0);
    return [
      !d.enabled && notice("Payments are switched off on this deployment (ENABLE_BILLING is false), so no new purchases can happen."),
      h("div", { class: "stat-row" }, stat("Active Plus", number.format(active), `≈ ${rupees.format(active * d.plus_price_inr)} a month at ${rupees.format(d.plus_price_inr)}`),
        stat("Day passes, 30 days", rupees.format(d.pass_revenue_inr.last_30d)), stat("Day passes, all time", rupees.format(d.pass_revenue_inr.all_time)),
        stat("Cancelled or halted", number.format((by.cancelled || 0) + (by.halted || 0) + (by.completed || 0)))),
      h("p", { class: "note" }, "Plus amounts come from Razorpay; this page shows subscription states. Refunds and cancellations are done in the Razorpay dashboard."),
      h("h3", { class: "subhead" }, "Recent subscriptions"),
      d.subscriptions.length ? table([["Account"], ["Status"], ["Renews"], ["Updated"]], d.subscriptions.map(item => h("tr", {}, h("td", {}, item.email),
        h("td", {}, tag(item.status, item.status === "active" ? "ok" : null), item.cancel_requested && h("span", { class: "muted" }, " · cancelling")),
        h("td", {}, date(item.renews_at)), h("td", {}, when(item.updated_at))))) : h("p", { class: "muted" }, "No subscriptions yet."),
      h("h3", { class: "subhead" }, "Recent day-pass orders"),
      d.orders.length ? table([["Account"], ["Pass"], ["Amount", "num"], ["Paid"]], d.orders.map(order => h("tr", {}, h("td", {}, order.email), h("td", {}, order.pass),
        h("td", { class: "num" }, rupees.format(order.amount_inr)), h("td", {}, order.paid_at ? when(order.paid_at) : h("span", { class: "muted" }, "Not paid")))))
        : h("p", { class: "muted" }, "No orders yet."),
    ];
  });
}

// ---------- Site controls ----------
const SWITCHES = [["signups_open", "New sign-ups", "People can create new accounts."],
  ["matchmaking_open", "Random Connect and member matching", "People can start searching for a match."],
  ["posting_open", "Community posts and comments", "Members can write posts and comments."],
  ["lounges_open", "Community lounges", "Members can start and join lounges."]];

function controls(panel) {
  view(panel, async () => {
    const data = await api("/admin/settings");
    const saved = data.controls;
    const draft = { ...saved };
    const status = h("div", { "aria-live": "polite" });
    const announcement = h("input", { id: "announcement", value: draft.announcement, maxLength: 200, placeholder: "Leave empty to hide the banner" });
    const preview = h("div", {});
    const saveButton = h("button", { class: "button button-primary", disabled: true }, "Save changes");
    const discard = h("button", { type: "button", class: "button button-ghost", disabled: true, onClick: () => controls(panel) }, "Discard changes");
    const refresh = () => {
      const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
      saveButton.disabled = discard.disabled = !dirty;
      preview.replaceChildren(draft.announcement ? h("div", { class: "banner banner-" + draft.announcement_tone, "aria-hidden": "true" }, draft.announcement) : "");
    };
    announcement.addEventListener("input", () => { draft.announcement = announcement.value; refresh(); });
    const form = h("form", { class: "controls", onSubmit: async event => {
      event.preventDefault();
      saveButton.disabled = true;
      try { const result = await api("/admin/settings", draft); Object.assign(saved, result.controls); refresh(); status.replaceChildren(notice("Saved. Live for everyone within a few seconds.", "ok")); }
      catch (err) { status.replaceChildren(notice(err.message, "error")); refresh(); }
    } },
      h("p", { class: "note" }, "Changes apply to everyone within a few seconds, without a redeploy. Every change is recorded in the audit log.",
        data.updated_at ? ` Last changed ${when(data.updated_at)} by ${data.updated_by || "an admin"}.` : ""),
      h("fieldset", { class: "card" }, h("legend", {}, "Announcement banner"),
        h("label", { class: "field", for: "announcement" }, "Message shown at the top of every page", announcement),
        h("div", { class: "tones", role: "radiogroup", "aria-label": "Banner style" }, ["info", "warning"].map(tone => h("label", {},
          h("input", { type: "radio", name: "tone", checked: draft.announcement_tone === tone, onChange: () => { draft.announcement_tone = tone; refresh(); } }),
          tone === "info" ? "Information" : "Warning"))), preview),
      h("fieldset", { class: "card" }, h("legend", {}, "Features"),
        h("p", { class: "note" }, "Turn a feature off to pause it during an incident, maintenance or an abuse wave. People see a short message saying it is paused."),
        SWITCHES.map(([key, label, description]) => {
          const hint = h("small", {}, draft[key] ? description : "Paused. People see a message saying it is paused.");
          return h("label", { class: "switch-row", for: key }, h("span", {}, h("strong", {}, label), hint),
            h("input", { id: key, type: "checkbox", role: "switch", class: "switch", checked: Boolean(draft[key]), onChange: event => {
              draft[key] = event.target.checked;
              hint.textContent = draft[key] ? description : "Paused. People see a message saying it is paused.";
              refresh();
            } }));
        })),
      status, h("div", { class: "form-actions" }, discard, saveButton));
    refresh();
    return form;
  });
}

// ---------- System health ----------
function health(panel) {
  view(panel, async () => {
    const d = await api("/admin/health");
    const c = d.checks;
    const rows = [
      ["Database", c.database.ok, `Migration ${c.database.revision || "unknown"}${c.database.expected ? ` of ${c.database.expected}` : ""}`,
        "The database is behind the code. Run the migration (see docs/DEPLOYMENT.md)."],
      ["Redis", c.redis.ok, c.redis.latency_ms === null ? "Unreachable" : `${c.redis.latency_ms} ms`,
        "Matching, presence and rate limits need Redis. Check REDIS_URL and the provider status."],
      ["Maintenance daemon", c.maintenance.ok, c.maintenance.heartbeat ? `Heartbeat fresh, ${c.maintenance.seconds_left}s left` : c.maintenance.required ? "No heartbeat" : "Not required in this environment",
        "Calls are refused until the daemon reports in. Check the maintenance service logs in Vercel: it may not be running, may fail at startup, or may be pointed at a different Redis."],
      ["Media", c.media.ok, `${c.media.provider}: ${c.media.status}`, "Video and voice need the media provider. Check its credentials and presets."],
    ];
    return [
      h("div", { class: "section-head" }, h("h2", {}, "System health"), pill(d.ok, "All systems healthy", "Needs attention")),
      h("p", { class: "note" }, `Checked ${when(d.checked_at)}. Refreshes every 15 seconds.`),
      h("ul", { class: "health" }, rows.map(([name, ok, detail, advice]) => h("li", { class: ok ? null : "bad" },
        h("div", {}, h("strong", {}, name), h("span", {}, detail), !ok && h("p", {}, advice)), pill(ok)))),
      h("h3", { class: "subhead" }, "Deployment flags"),
      h("p", { class: "note" }, "Set through environment variables and changed by redeploying. Use Site controls for switches that apply instantly."),
      h("dl", { class: "flags" }, Object.entries(d.flags).map(([key, value]) => h("div", {}, h("dt", {}, words(key)),
        h("dd", {}, typeof value === "boolean" ? tag(value ? "On" : "Off", value ? "ok" : null) : value)))),
    ];
  }, 15000);
}

// ---------- Audit log ----------
function audit(panel) {
  view(panel, async () => {
    const { actions } = await api("/admin/audit");
    if (!actions.length) return h("div", { class: "empty" }, "No actions recorded yet.");
    return table([["When"], ["Action"], ["By"], ["Account"], ["Details"]], actions.map(action => h("tr", {},
      h("td", { class: "nowrap" }, when(action.created_at)), h("td", {}, tag(words(action.action))), h("td", {}, action.by),
      h("td", {}, action.subject ? [h("strong", {}, action.subject.name), h("small", {}, action.subject.email)] : h("span", { class: "muted" }, "—")),
      h("td", { class: "wrap" }, action.note || "—"))));
  });
}

const VIEWS = { launch: launchTab, overview, funnel: funnelTab, experts: expertsTab, reports, users, communities: communitiesTab, billing, controls, health, audit, accounts, decisions };
boot();
