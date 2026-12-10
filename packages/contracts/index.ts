import { z } from "zod";

export const mode = z.enum(["text", "audio", "video"]);
export type Mode = z.infer<typeof mode>;
export const session = z.object({
  id: z.uuid(), display_name: z.string(), email: z.email(),
  eligible: z.boolean(), age_check_available: z.boolean(),
  age_check_underage: z.boolean().default(false),
  conversations_enabled: z.boolean(), matchmaking_enabled: z.boolean(), private_rooms_enabled: z.boolean(),
  plus: z.boolean().default(false),
  premium_until: z.string().nullable().default(null),
  gender: z.enum(["male", "female", "other"]).nullable().default(null),
  country: z.string().nullable().default(null),
});
export type Session = z.infer<typeof session>;
export const subscription = z.object({
  status: z.string(), current_end: z.string().nullable(), cancel_requested: z.boolean(),
});
export const dayPass = z.object({ id: z.enum(["1d", "3d", "7d"]), days: z.number().int(), price_inr: z.number().int() });
export type DayPass = z.infer<typeof dayPass>;
const plan = z.object({ name: z.string(), price_inr: z.number().int(), interval: z.string() });
export const catalog = z.object({
  enabled: z.boolean(), passes: z.array(dayPass), plus_available: z.boolean(), plan,
});
export const billing = z.object({
  enabled: z.boolean(), key_id: z.string().nullable(), plan, plus_available: z.boolean().default(false),
  plus: z.boolean(), subscription: subscription.nullable(),
  passes: z.array(dayPass).default([]), premium_until: z.string().nullable().default(null),
});
export const passOrder = z.object({ order_id: z.string(), key_id: z.string(), amount: z.number().int(), currency: z.string() });
export const passState = z.object({ premium_until: z.string().nullable() });
export const online = z.object({ online: z.number().int() });
export const checkout = z.object({ subscription_id: z.string(), key_id: z.string() });
export const billingState = z.object({ plus: z.boolean(), subscription: subscription.nullable() });
export const conversation = z.object({
  id: z.uuid(), mode, state: z.enum(["invited", "active", "ended"]),
  expires_at: z.string(), consented: z.boolean(), partner: z.string().nullable(),
});
export type Conversation = z.infer<typeof conversation>;
export const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const invite = z.object({ id: z.uuid(), token });
export const media = z.union([
  z.object({ provider: z.literal("realtimekit"), token: z.string() }),
  z.object({ url: z.string(), token: z.string(), provider: z.literal("livekit").default("livekit") }),
]);
export const message = z.object({ message: z.string() });
export const credentials = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});
export const registration = credentials.extend({
  display_name: z.string().trim().min(2, "Enter at least two characters for your name.").max(60),
});

export const roomSummary = z.object({
  id: z.uuid(), title: z.string(), mode, starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }), capacity: z.number().int(),
  state: z.enum(["waiting", "approved", "left", "removed"]), locked: z.boolean(), host: z.boolean(), closed: z.boolean(),
});
export const privateRoom = roomSummary.extend({
  participants: z.array(z.object({ id: z.uuid(), name: z.string(), state: z.enum(["waiting", "approved"]) })),
});

// Expert Sessions and the wallet. Money is in rupees, possibly with paise.
export const expertCategory = z.enum(["wellness", "health", "career", "fitness", "legal", "learning", "astrology"]);
export const expert = z.object({
  id: z.uuid(), name: z.string(), headline: z.string(), category: expertCategory, category_label: z.string(),
  bio: z.string(), languages: z.array(z.string()), experience_years: z.number().int(), rate_inr: z.number(),
  online: z.boolean(), busy: z.boolean(), minutes_total: z.number().int(), usual_hours: z.string(),
  rating: z.number().nullable(), ratings: z.number().int(),
});
export type Expert = z.infer<typeof expert>;
const categoryOption = z.object({ id: expertCategory, label: z.string() });
export const expertDirectory = z.object({
  categories: z.array(categoryOption), fee_percent: z.number().int(), min_minutes: z.number().int(), experts: z.array(expert),
});
export const expertCall = z.object({
  id: z.uuid(), role: z.enum(["client", "expert"]),
  state: z.enum(["requested", "active", "ended", "declined", "missed", "cancelled"]), end_reason: z.string().nullable(),
  expert: z.object({ id: z.uuid(), name: z.string(), headline: z.string() }), partner: z.string(), mode,
  rate_inr: z.number(), created_at: z.string(), accepted_at: z.string().nullable(), ended_at: z.string().nullable(),
  ends_at: z.string().nullable(), minutes: z.number().int(), charged_inr: z.number().nullable(),
  earned_inr: z.number().nullable(), balance_inr: z.number().nullable(), rating: z.number().int().nullable(),
});
export type ExpertCall = z.infer<typeof expertCall>;
export const ownExpert = expert.extend({
  status: z.enum(["pending", "approved", "rejected", "suspended"]), review_note: z.string(),
  qualifications: z.string(), payout_upi: z.string(), available: z.boolean(),
  earned_inr: z.number(), paid_out_inr: z.number(), owed_inr: z.number(),
  payout_requested_at: z.string().nullable(), min_payout_inr: z.number(),
});
export const expertPayouts = z.array(z.object({ amount_inr: z.number(), reference: z.string(), created_at: z.string() }));
export const expertAlert = z.object({ on: z.boolean() });
export const expertStudio = z.object({
  profile: ownExpert.nullable(), incoming: expertCall.nullable(), fee_percent: z.number().int(),
  rate_range_inr: z.tuple([z.number().int(), z.number().int()]), categories: z.array(categoryOption),
});
export const wallet = z.object({
  balance_inr: z.number(), topups_enabled: z.boolean(), amounts_inr: z.array(z.number().int()),
  entries: z.array(z.object({ kind: z.enum(["topup", "call", "credit", "debit"]), amount_inr: z.number(), note: z.string(), created_at: z.string() })),
});
export const walletBalance = z.object({ balance_inr: z.number() });
