"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@conviya/ui";
import { ArrowBigDown, ArrowBigUp, ArrowLeft, BadgeCheck, Flag, MessageCircle, MessagesSquare, Mic, Radio, Shuffle, Trash2, Users, Video } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { api, errorMessage, useAccount } from "@/lib/client";
import { ago, categoryLabels, community as communitySchema, compact, feed, lounges as loungesSchema, post as postSchema, thread as threadSchema,
  type Community, type Post } from "@/lib/communities";
import { CommunityMark, JoinButton } from "./communities";
import { ShareBar } from "./share";

type Tab = "posts" | "lounges" | "meet";
const reportCategories = [["harassment", "Harassment"], ["sexual_content", "Sexual content"], ["scam", "Scam or spam"],
  ["threat", "Threat or violence"], ["underage", "Someone under 18"], ["other", "Something else"]] as const;

function useCommunity(slug: string, initial?: Community) {
  return useQuery({
    // The server-rendered snapshot is cached and has no viewer state, so refresh it right away.
    queryKey: ["community", slug], initialData: initial, initialDataUpdatedAt: 0,
    queryFn: ({ signal }) => api(`/communities/${slug}`, communitySchema, undefined, signal),
  });
}

/** Shown instead of member-only content to visitors who still need to sign in, verify age, or join. */
function Gate({ item, need }: { item: Community; need: "read" | "join" }) {
  const account = useAccount();
  if (account.isPending) return <Notice>Loading…</Notice>;
  if (!account.data) return <div className="gate-card"><h3>Join Trust Meet to see the conversation</h3>
    <p>Posts, comments and live lounges in {item.name} are for signed-in members aged 18+. It is free and takes under a minute.</p>
    <div className="gate-actions"><Link className="button button-primary" href={`/account/register?next=/c/${item.slug}`}>Join free</Link>
      <Link className="button button-ghost" href={`/account/login?next=/c/${item.slug}`}>Sign in</Link></div></div>;
  if (!account.data.eligible) return <div className="gate-card"><h3>Confirm you are 18+</h3>
    <p>Communities are for adults. Confirm your age once on your account page to read and take part.</p>
    <Link className="button button-primary" href="/account">Confirm my age</Link></div>;
  if (need === "join" && !item.joined) return <div className="gate-card gate-inline"><p>Join {item.name} to take part.</p><JoinButton item={item} /></div>;
  return null;
}

export function CommunityHub({ slug, initial }: { slug: string; initial: Community }) {
  const detail = useCommunity(slug, initial);
  const [tab, setTab] = useState<Tab>("posts");
  const item = detail.data ?? initial;
  const tabs: [Tab, string, ReactNode][] = [
    ["posts", "Posts", <MessagesSquare key="p" size={16} />],
    ["lounges", item.live_lounges ? `Live lounges (${item.live_lounges})` : "Live lounges", <Radio key="l" size={16} />],
    ["meet", "Meet members", <Shuffle key="m" size={16} />],
  ];
  return <div className="hub">
    <Link className="back-link" href="/communities"><ArrowLeft size={16} /> All communities</Link>
    <header className={"hub-header cat-" + item.category}>
      <div className="hub-identity">
        <CommunityMark item={item} size={64} />
        <div>
          <h1>{item.name}{item.official && <BadgeCheck size={20} aria-label="Official community" />}</h1>
          <span className="hub-slug">c/{item.slug} · {categoryLabels[item.category]}</span>
        </div>
        <div className="hub-join"><JoinButton item={item} /></div>
      </div>
      <p className="hub-description">{item.description}</p>
      <div className="community-stats">
        <span><Users size={14} /> {compact(item.member_count)} {item.member_count === 1 ? "member" : "members"}</span>
        <span>{compact(item.post_count)} posts</span>
        {item.live_lounges > 0 && <span className="live-pill"><Radio size={13} /> {item.live_lounges} live now</span>}
      </div>
      <ShareBar path={`/c/${item.slug}`} text={`Join ${item.name} on Trust Meet: ${item.description}`} />
    </header>
    {item.banned ? <Notice error>You were removed from this community by its moderators.</Notice> : <>
      <div className="hub-tabs" role="tablist" aria-label={`${item.name} sections`}>
        {tabs.map(([value, label, icon]) => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{icon}{label}</button>)}
      </div>
      <div role="tabpanel">
        {tab === "posts" ? <Feed item={item} /> : tab === "lounges" ? <Lounges item={item} /> : <Meet item={item} />}
      </div>
    </>}
  </div>;
}

function Feed({ item }: { item: Community }) {
  const account = useAccount();
  const [sort, setSort] = useState<"hot" | "new" | "top">("hot");
  const ready = !!account.data?.eligible;
  const posts = useInfiniteQuery({
    queryKey: ["posts", item.slug, sort], enabled: ready, initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api(`/communities/${item.slug}/posts?sort=${sort}&page=${pageParam}`, feed, undefined, signal),
    getNextPageParam: (last, pages) => last.more && pages.length <= 20 ? pages.length : undefined,
  });
  if (!ready) return <Gate item={item} need="read" />;
  const list = posts.data?.pages.flatMap(page => page.posts) ?? [];
  return <>
    {item.joined ? <Composer item={item} /> : <Gate item={item} need="join" />}
    <div className="segmented feed-sort" role="tablist" aria-label="Sort posts">
      {(["hot", "new", "top"] as const).map(value => <button key={value} role="tab" aria-selected={sort === value} onClick={() => setSort(value)}>
        {value === "hot" ? "Hot" : value === "new" ? "New" : "Top"}</button>)}
    </div>
    {posts.isError ? <Notice error>{errorMessage(posts.error)}</Notice> : posts.isPending ? <Notice>Loading posts…</Notice> :
      list.length ? <ul className="post-list">{list.map(entry => <li key={entry.id}><PostCard slug={item.slug} entry={entry} /></li>)}</ul> :
      <div className="mod-empty"><MessagesSquare size={26} /><p>No posts yet. Start the first conversation.</p></div>}
    {posts.hasNextPage && <button className="button button-outline load-more" disabled={posts.isFetchingNextPage} onClick={() => posts.fetchNextPage()}>
      {posts.isFetchingNextPage ? "Loading…" : "Load more"}</button>}
  </>;
}

function Composer({ item }: { item: Community }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const publish = useMutation({
    mutationFn: () => api(`/communities/${item.slug}/posts`, postSchema, { title, body }),
    onSuccess: async () => {
      setTitle(""); setBody(""); setOpen(false);
      await Promise.all([client.invalidateQueries({ queryKey: ["posts", item.slug] }), client.invalidateQueries({ queryKey: ["community", item.slug] })]);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    publish.mutate();
  }
  return <form className="composer" onSubmit={submit}>
    <input aria-label="Post title" placeholder={`Start a conversation in ${item.name}`} maxLength={140} minLength={3} required
      value={title} onFocus={() => setOpen(true)} onChange={event => setTitle(event.target.value)} />
    {open && <>
      <textarea aria-label="Post text (optional)" placeholder="Add details (optional)" maxLength={4000} rows={4}
        value={body} onChange={event => setBody(event.target.value)} />
      <div className="composer-actions">
        <small>Be kind. No phone numbers, no spam.</small>
        <button type="button" className="button button-ghost button-small" onClick={() => { setOpen(false); publish.reset(); }}>Cancel</button>
        <button className="button button-primary button-small" disabled={publish.isPending || title.trim().length < 3}>{publish.isPending ? "Posting…" : "Post"}</button>
      </div>
    </>}
    {publish.isError && <Notice error>{errorMessage(publish.error)}</Notice>}
  </form>;
}

function Votes({ slug, entry }: { slug: string; entry: Post }) {
  const client = useQueryClient();
  const [state, setState] = useState({ score: entry.score, mine: entry.my_vote });
  const vote = useMutation({
    mutationFn: (value: number) => api(`/communities/${slug}/posts/${entry.id}/vote`, z.object({ score: z.number(), my_vote: z.number() }), { value }),
    onMutate: value => setState(previous => ({ score: previous.score + value - previous.mine, mine: value })),
    onSuccess: result => setState({ score: result.score, mine: result.my_vote }),
    onError: () => setState({ score: entry.score, mine: entry.my_vote }),
    onSettled: () => client.invalidateQueries({ queryKey: ["thread", slug, entry.id] }),
  });
  return <div className="votes" aria-label="Votes">
    <button aria-label="Upvote" aria-pressed={state.mine === 1} disabled={vote.isPending} onClick={() => vote.mutate(state.mine === 1 ? 0 : 1)}><ArrowBigUp size={20} /></button>
    <strong aria-live="polite">{state.score >= 1000 ? compact(state.score) : state.score}</strong>
    <button aria-label="Downvote" aria-pressed={state.mine === -1} disabled={vote.isPending} onClick={() => vote.mutate(state.mine === -1 ? 0 : -1)}><ArrowBigDown size={20} /></button>
  </div>;
}

function ReportMenu({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const report = useMutation({ mutationFn: (category: string) => api(path, z.object({ message: z.string() }), { category }) });
  if (report.isSuccess) return <span className="post-action-note">Reported. Thank you.</span>;
  return <span className="report-menu">
    <button className="post-action" aria-expanded={open} onClick={() => setOpen(!open)}><Flag size={15} /> Report</button>
    {open && <span className="report-options" role="menu">
      {reportCategories.map(([value, label]) => <button key={value} role="menuitem" disabled={report.isPending}
        onClick={() => report.mutate(value)}>{label}</button>)}
      {report.isError && <span className="error-text">{errorMessage(report.error)}</span>}
    </span>}
  </span>;
}

function RemoveButton({ path, onDone, label }: { path: string; onDone: () => void; label: string }) {
  const remove = useMutation({ mutationFn: () => api(path, z.null(), {}), onSuccess: onDone });
  return <button className="post-action" disabled={remove.isPending}
    onClick={() => { if (window.confirm(`Remove this ${label}? This can't be undone.`)) remove.mutate(); }}><Trash2 size={15} /> Remove</button>;
}

function PostCard({ slug, entry, full = false }: { slug: string; entry: Post; full?: boolean }) {
  const client = useQueryClient();
  const router = useRouter();
  const href = `/c/${slug}/p/${entry.id}`;
  return <article className="post-card">
    <Votes key={`${entry.score}:${entry.my_vote}`} slug={slug} entry={entry} />
    <div className="post-main">
      <span className="post-meta">{entry.author} · {ago(entry.created_at)}</span>
      {full ? <h1 className="post-title">{entry.title}</h1> : <h3 className="post-title"><Link href={href}>{entry.title}</Link></h3>}
      {entry.body && <p className={"post-body" + (full ? "" : " post-body-clip")}>{entry.body}</p>}
      <div className="post-actions">
        {!full && <Link className="post-action" href={href}><MessageCircle size={15} /> {entry.comment_count} {entry.comment_count === 1 ? "comment" : "comments"}</Link>}
        <ShareBar compact path={href} text={entry.title} />
        {!entry.mine && <ReportMenu path={`/communities/${slug}/posts/${entry.id}/report`} />}
        {entry.can_remove && <RemoveButton label="post" path={`/communities/${slug}/posts/${entry.id}/remove`} onDone={() => {
          void client.invalidateQueries({ queryKey: ["posts", slug] });
          void client.invalidateQueries({ queryKey: ["community", slug] });
          if (full) router.push(`/c/${slug}`);
        }} />}
      </div>
    </div>
  </article>;
}

function Lounges({ item }: { item: Community }) {
  const account = useAccount();
  const router = useRouter();
  const client = useQueryClient();
  const ready = !!account.data?.eligible;
  const list = useQuery({
    queryKey: ["lounges", item.slug], enabled: ready, refetchInterval: 10_000,
    queryFn: ({ signal }) => api(`/communities/${item.slug}/lounges`, loungesSchema, undefined, signal),
  });
  const join = useMutation({
    mutationFn: (id: string) => api(`/communities/${item.slug}/lounges/${id}/join`, z.object({ id: z.uuid() }), {}),
    onSuccess: result => router.push(`/private-rooms/${result.id}`),
  });
  const start = useMutation({
    mutationFn: (body: object) => api(`/communities/${item.slug}/lounges`, z.object({ id: z.uuid() }), body),
    onSuccess: async result => {
      await client.invalidateQueries({ queryKey: ["community", item.slug] });
      router.push(`/private-rooms/${result.id}`);
    },
  });
  if (!ready) return <Gate item={item} need="read" />;
  const icon = (mode: string) => mode === "video" ? <Video size={16} /> : mode === "audio" ? <Mic size={16} /> : <MessageCircle size={16} />;
  return <>
    <p className="tab-intro">Lounges are live group rooms for up to 12 members. Drop in, talk, leave whenever you like.</p>
    {list.isError ? <Notice error>{errorMessage(list.error)}</Notice> : list.isPending ? <Notice>Loading lounges…</Notice> :
      list.data.lounges.length ? <ul className="lounge-list">{list.data.lounges.map(room => <li key={room.id} className="lounge-card">
        <span className="lounge-icon">{icon(room.mode)}</span>
        <div><strong>{room.title}</strong><small>Hosted by {room.host} · {room.people}/{room.capacity} inside · ends {new Date(room.ends_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></div>
        <button className="button button-primary button-small" disabled={!item.joined || join.isPending || room.people >= room.capacity || room.locked}
          onClick={() => join.mutate(room.id)}>{room.mine ? "Return" : room.people >= room.capacity ? "Full" : "Join"}</button>
      </li>)}</ul> :
      <div className="mod-empty"><Radio size={26} /><p>No one is live right now. Start a lounge and others will see it here.</p></div>}
    {join.isError && <Notice error>{errorMessage(join.error)}</Notice>}
    {item.joined ? <form className="lounge-form" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      start.mutate({ title: form.get("title"), mode: form.get("mode"), duration_minutes: Number(form.get("duration")) });
    }}>
      <h3>Start a lounge</h3>
      <input name="title" aria-label="Lounge name" placeholder="e.g. Match day watch-along" required minLength={2} maxLength={80} />
      <select name="mode" aria-label="Lounge type" defaultValue="audio">
        <option value="audio">Voice</option><option value="video">Video</option><option value="text">Text</option></select>
      <select name="duration" aria-label="Duration" defaultValue="60">
        <option value="30">30 min</option><option value="60">1 hour</option><option value="120">2 hours</option></select>
      <button className="button button-primary" disabled={start.isPending}>{start.isPending ? "Starting…" : "Go live"}</button>
      {start.isError && <Notice error>{errorMessage(start.error)}</Notice>}
    </form> : <Gate item={item} need="join" />}
  </>;
}

function Meet({ item }: { item: Community }) {
  const account = useAccount();
  if (!account.data?.eligible) return <Gate item={item} need="read" />;
  if (!item.joined) return <Gate item={item} need="join" />;
  const modes = [["video", "Video", Video], ["audio", "Voice", Mic], ["text", "Text", MessageCircle]] as const;
  return <div className="meet-card">
    <Shuffle size={28} />
    <h3>Meet someone from {item.name}</h3>
    <p>Get matched one-to-one with another member of this community. Same safety rules as Random Connect: both people accept before cameras turn on, and Next, Block and Report work as usual.</p>
    <div className="meet-modes">{modes.map(([mode, label, Icon]) =>
      <Link key={mode} className="button button-primary" href={`/connect?mode=${mode}&community=${item.slug}`}><Icon size={17} /> {label}</Link>)}</div>
  </div>;
}

export function PostThread({ slug, id }: { slug: string; id: string }) {
  const account = useAccount();
  const client = useQueryClient();
  const detail = useCommunity(slug);
  const ready = !!account.data?.eligible;
  const data = useQuery({
    queryKey: ["thread", slug, id], enabled: ready,
    queryFn: ({ signal }) => api(`/communities/${slug}/posts/${id}`, threadSchema, undefined, signal),
  });
  const [body, setBody] = useState("");
  const reply = useMutation({
    mutationFn: () => api(`/communities/${slug}/posts/${id}/comments`, z.object({ id: z.uuid() }).passthrough(), { body }),
    onSuccess: () => { setBody(""); return client.invalidateQueries({ queryKey: ["thread", slug, id] }); },
  });
  const item = detail.data;
  if (detail.isError) return <Notice error>{errorMessage(detail.error)}</Notice>;
  if (!item) return <Notice>Loading…</Notice>;
  return <div className="hub">
    <Link className="back-link" href={`/c/${slug}`}><ArrowLeft size={16} /> {item.name}</Link>
    {!ready ? <Gate item={item} need="read" /> : data.isError ? <Notice error>{errorMessage(data.error)}</Notice> : !data.data ? <Notice>Loading post…</Notice> : <>
      <PostCard slug={slug} entry={data.data.post} full />
      <section className="comments" aria-labelledby="comments-title">
        <h2 id="comments-title" className="small-heading">{data.data.comments.length} {data.data.comments.length === 1 ? "comment" : "comments"}</h2>
        {item.joined ? <form className="composer" onSubmit={event => { event.preventDefault(); reply.mutate(); }}>
          <textarea aria-label="Write a comment" placeholder="Add to the conversation" rows={3} maxLength={2000} required
            value={body} onChange={event => setBody(event.target.value)} />
          <div className="composer-actions"><small>Be kind. No phone numbers, no spam.</small>
            <button className="button button-primary button-small" disabled={reply.isPending || !body.trim()}>{reply.isPending ? "Posting…" : "Comment"}</button></div>
          {reply.isError && <Notice error>{errorMessage(reply.error)}</Notice>}
        </form> : <Gate item={item} need="join" />}
        <ul className="comment-list">{data.data.comments.map(entry => <li key={entry.id} className="comment">
          <span className="post-meta">{entry.author} · {ago(entry.created_at)}</span>
          <p>{entry.body}</p>
          <div className="post-actions">
            {!entry.mine && <ReportMenu path={`/communities/${slug}/comments/${entry.id}/report`} />}
            {entry.can_remove && <RemoveButton label="comment" path={`/communities/${slug}/comments/${entry.id}/remove`}
              onDone={() => void client.invalidateQueries({ queryKey: ["thread", slug, id] })} />}
          </div>
        </li>)}</ul>
      </section>
    </>}
  </div>;
}
