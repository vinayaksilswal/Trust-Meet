import { z } from "zod";

export const categories = ["entertainment", "sports", "tech", "careers", "education", "gaming", "music", "lifestyle",
  "wellness", "culture", "other"] as const;
export type Category = typeof categories[number];

export const categoryLabels: Record<Category, string> = {
  entertainment: "Entertainment", sports: "Sports", tech: "Tech", careers: "Careers", education: "Education",
  gaming: "Gaming", music: "Music", lifestyle: "Lifestyle", wellness: "Wellness", culture: "Culture", other: "Other",
};

export const slugPattern = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

export const community = z.object({
  slug: z.string(), name: z.string(), description: z.string(), category: z.enum(categories),
  official: z.boolean(), member_count: z.number(), post_count: z.number(), live_lounges: z.number(),
  created_at: z.string(), joined: z.boolean(), role: z.enum(["owner", "mod", "member"]).nullable().optional(),
  banned: z.boolean().optional(),
});
export type Community = z.infer<typeof community>;

export const directory = z.object({ communities: z.array(community) });

export const post = z.object({
  id: z.uuid(), title: z.string(), body: z.string(), score: z.number(), comment_count: z.number(),
  created_at: z.string(), author: z.string(), my_vote: z.number(), mine: z.boolean(), can_remove: z.boolean(),
});
export type Post = z.infer<typeof post>;
export const feed = z.object({ posts: z.array(post), more: z.boolean() });

export const comment = z.object({
  id: z.uuid(), body: z.string(), author: z.string(), created_at: z.string(), mine: z.boolean(), can_remove: z.boolean(),
});
export const thread = z.object({ post, comments: z.array(comment) });

export const lounge = z.object({
  id: z.uuid(), title: z.string(), mode: z.enum(["text", "audio", "video"]), capacity: z.number(), people: z.number(),
  host: z.string(), ends_at: z.string(), locked: z.boolean(), mine: z.boolean(),
});
export const lounges = z.object({ lounges: z.array(lounge) });

export const referral = z.object({
  code: z.string(), path: z.string(), invited: z.number(), rewarded: z.number(), days_earned: z.number(),
  cap: z.number(), claimed: z.boolean(), can_claim: z.boolean(),
});

export const REFERRAL_KEY = "trust-meet-ref";

export function compact(value: number) {
  if (value < 1000) return String(value);
  const unit = value < 1_000_000 ? ["k", 1000] as const : ["M", 1_000_000] as const;
  const scaled = value / unit[1];
  return (scaled < 10 ? scaled.toFixed(1).replace(/\.0$/, "") : Math.floor(scaled)) + unit[0];
}

export function ago(iso: string) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const [value, unit] = seconds < 3600 ? [seconds / 60, "m"] : seconds < 86400 ? [seconds / 3600, "h"] : [seconds / 86400, "d"];
  return Math.floor(value) + unit + " ago";
}
