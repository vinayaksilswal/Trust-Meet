"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Notice } from "@conviya/ui";
import { BadgeCheck, Plus, Radio, Search, Sparkles, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState, type FormEvent } from "react";
import { z } from "zod";
import { api, errorMessage, useAccount } from "@/lib/client";
import { categories, categoryLabels, community, compact, directory, slugPattern, type Category, type Community } from "@/lib/communities";

export function useMembership(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (join: boolean) => api(`/communities/${slug}/${join ? "join" : "leave"}`, z.object({ joined: z.boolean() }), {}),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ["communities"] }),
      client.invalidateQueries({ queryKey: ["community", slug] }),
    ]),
  });
}

export function CommunityMark({ item, size = 44 }: { item: Pick<Community, "name" | "category">; size?: number }) {
  return <span className={"community-mark cat-" + item.category} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
    {Array.from(item.name)[0]?.toUpperCase()}
  </span>;
}

/** Join button that sends signed-out or under-verified visitors to the right next step. */
export function JoinButton({ item, small = false }: { item: Community; small?: boolean }) {
  const account = useAccount();
  const membership = useMembership(item.slug);
  const router = useRouter();
  const size = small ? " button-small" : "";
  if (item.banned) return null;
  if (item.joined) {
    if (item.role === "owner") return <span className={"button button-ghost" + size} aria-disabled="true">Owner</span>;
    return <button className={"button button-outline" + size} disabled={membership.isPending}
      onClick={event => { event.preventDefault(); membership.mutate(false); }}>Joined</button>;
  }
  return <button className={"button button-primary" + size} disabled={membership.isPending}
    onClick={event => {
      event.preventDefault();
      if (!account.data) router.push(`/account/register?next=/c/${item.slug}`);
      else if (!account.data.eligible) router.push("/account");
      else membership.mutate(true);
    }}>{membership.isPending ? "Joining…" : "Join"}</button>;
}

function CommunityCard({ item }: { item: Community }) {
  return <article className="community-card">
    <div className="community-card-top">
      <CommunityMark item={item} />
      <div className="community-card-title">
        <h3><Link className="card-stretch" href={`/c/${item.slug}`}>{item.name}</Link>{item.official && <BadgeCheck size={15} aria-label="Official community" />}</h3>
        <span>c/{item.slug}</span>
      </div>
      <JoinButton item={item} small />
    </div>
    <p>{item.description}</p>
    <div className="community-stats">
      <span><Users size={14} /> {compact(item.member_count)} {item.member_count === 1 ? "member" : "members"}</span>
      <span>{compact(item.post_count)} posts</span>
      {item.live_lounges > 0 && <span className="live-pill"><Radio size={13} /> {item.live_lounges} live</span>}
    </div>
  </article>;
}

export function CommunityDirectory() {
  const account = useAccount();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"" | Category>("");
  const [sort, setSort] = useState<"popular" | "new">("popular");
  const [creating, setCreating] = useState(false);
  const search = useDeferredValue(query.trim());
  const params = new URLSearchParams({ sort, ...(search && { q: search }), ...(category && { category }) });
  const list = useQuery({
    queryKey: ["communities", search, category, sort],
    queryFn: ({ signal }) => api(`/communities?${params}`, directory, undefined, signal),
    placeholderData: previous => previous,
  });
  const mine = list.data?.communities.filter(item => item.joined) ?? [];
  return <>
    <section className="communities-hero">
      <span className="eyebrow">Communities</span>
      <h1>Find your people</h1>
      <p>Join communities of like-minded people across India. Post, discuss, jump into live voice and video lounges, or get matched one-to-one with someone who shares your interests.</p>
      <div className="communities-hero-actions">
        {account.data?.eligible ? <button className="button button-primary" onClick={() => setCreating(true)}><Plus size={17} /> Create a community</button>
          : <Link className="button button-primary" href={account.data ? "/account" : "/account/register?next=/communities"}><Sparkles size={17} /> Join free to take part</Link>}
      </div>
    </section>

    <div className="communities-toolbar">
      <label className="communities-search"><Search size={17} aria-hidden="true" />
        <input type="search" placeholder="Search communities" aria-label="Search communities" maxLength={60}
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div className="segmented" role="tablist" aria-label="Sort communities">
        {(["popular", "new"] as const).map(value => <button key={value} role="tab" aria-selected={sort === value}
          onClick={() => setSort(value)}>{value === "popular" ? "Popular" : "Newest"}</button>)}
      </div>
    </div>
    <div className="chip-row" role="group" aria-label="Filter by category">
      <button aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
      {categories.map(value => <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{categoryLabels[value]}</button>)}
    </div>

    {mine.length > 0 && !search && !category && <section className="band band-tight" aria-labelledby="mine-title">
      <h2 id="mine-title" className="small-heading">Your communities</h2>
      <div className="mine-row">{mine.map(item => <Link key={item.slug} href={`/c/${item.slug}`} className="mine-pill">
        <CommunityMark item={item} size={26} />{item.name}{item.live_lounges > 0 && <span className="live-dot" aria-label="Live now" />}</Link>)}</div>
    </section>}

    {list.isError ? <Notice error>{errorMessage(list.error)}</Notice> :
      !list.data ? <div className="community-grid">{Array.from({ length: 6 }, (_, index) => <div key={index} className="community-card skeleton" />)}</div> :
      list.data.communities.length ? <div className="community-grid">{list.data.communities.map(item => <CommunityCard key={item.slug} item={item} />)}</div> :
      <div className="mod-empty"><Search size={26} /><p>No communities match. Why not start one?</p></div>}

    {creating && <CreateCommunity onClose={() => setCreating(false)} />}
  </>;
}

function toSlug(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "");
}

function CreateCommunity({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [edited, setEdited] = useState(false);
  const address = edited ? slug : toSlug(name);
  const create = useMutation({
    mutationFn: (body: object) => api("/communities", community, body),
    onSuccess: async created => {
      await client.invalidateQueries({ queryKey: ["communities"] });
      router.push(`/c/${created.slug}`);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    create.mutate({ name, slug: address, category: form.get("category"), description: form.get("description") });
  }
  const validSlug = slugPattern.test(address);
  return <div className="modal-backdrop" role="presentation" onClick={onClose}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={event => event.stopPropagation()}>
      <button className="icon-button modal-close" aria-label="Close" onClick={onClose}><X size={19} /></button>
      <h2 id="create-title">Create a community</h2>
      <p className="modal-sub">Bring together people who care about the same thing. You become its owner and can moderate it.</p>
      <form className="form-stack" onSubmit={submit}>
        <label className="field"><span>Name</span>
          <input name="name" required minLength={3} maxLength={60} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Pune Startup Founders" /></label>
        <label className="field"><span>Address</span>
          <div className="prefix-input"><span>trustmeet / c /</span>
            <input name="slug" required value={address} maxLength={32} aria-invalid={!!address && !validSlug}
              onChange={event => { setEdited(true); setSlug(event.target.value.toLowerCase()); }} /></div>
          <small>3–32 lowercase letters, numbers or hyphens.</small></label>
        <label className="field"><span>Category</span>
          <select name="category" required defaultValue="">
            <option value="" disabled>Choose a category</option>
            {categories.map(value => <option key={value} value={value}>{categoryLabels[value]}</option>)}
          </select></label>
        <label className="field"><span>What is it about?</span>
          <textarea name="description" required minLength={10} maxLength={300} rows={3} placeholder="Who should join, and what do you talk about?" /></label>
        <p className="form-hint">Communities follow the <Link href="/guidelines">Community Guidelines</Link>. Sharing phone numbers is not allowed.</p>
        {create.isError && <Notice error>{errorMessage(create.error)}</Notice>}
        <button className="button button-primary" disabled={create.isPending || !validSlug}>{create.isPending ? "Creating…" : "Create community"}</button>
      </form>
    </div>
  </div>;
}

/** Home page strip: the most popular communities, linking into the directory. */
export function PopularCommunities() {
  const list = useQuery({
    queryKey: ["communities", "", "", "popular"],
    queryFn: ({ signal }) => api("/communities?sort=popular", directory, undefined, signal),
  });
  if (!list.data?.communities.length) return null;
  return <section className="band" aria-labelledby="popular-title">
    <div className="section-heading"><span className="eyebrow">Communities</span><h2 id="popular-title">Find your people</h2>
      <p>Join groups of like-minded people, go live in lounges, or get matched with someone who shares your interests.</p></div>
    <div className="community-grid">{list.data.communities.slice(0, 6).map(item => <CommunityCard key={item.slug} item={item} />)}</div>
    <Link className="button button-outline see-all" href="/communities">Browse all communities</Link>
  </section>;
}
