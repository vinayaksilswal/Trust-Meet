import { ImageResponse } from "next/og";
import { slugPattern, type Community } from "@/lib/communities";
import { serverApi } from "@/lib/server-api";

export const alt = "A community on Trust Meet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = slugPattern.test(slug) ? await serverApi<Community>(`/communities/${slug}`, 300) : null;
  const name = item?.name ?? "Trust Meet Communities";
  // Small counts read as "empty" in a share preview, so they are left out rather than shown.
  const members = item && item.member_count >= 25 ? `${item.member_count.toLocaleString("en-IN")} members` : "Join the conversation";
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      padding: 72, background: "linear-gradient(135deg, #0f3d33 0%, #19634e 60%, #2f8a6c 100%)", color: "#fff", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700 }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fff", color: "#19634e", display: "flex",
          alignItems: "center", justifyContent: "center", fontSize: 32 }}>T</div>Trust Meet
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontSize: 30, opacity: 0.85 }}>{item ? `c/${item.slug}` : "Communities"}</div>
        <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>{name}</div>
        <div style={{ fontSize: 32, opacity: 0.9, maxWidth: 1000 }}>{item?.description.slice(0, 120) ?? "Posts, live lounges and one-to-one matches with like-minded people."}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
        <span>{members}</span><span style={{ background: "#fff", color: "#19634e", padding: "10px 26px", borderRadius: 999, fontWeight: 700 }}>Join free</span>
      </div>
    </div>,
    size,
  );
}
