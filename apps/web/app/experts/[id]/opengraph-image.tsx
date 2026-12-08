import { ImageResponse } from "next/og";
import { z } from "zod";
import type { Expert } from "@conviya/contracts";
import { serverApi } from "@/lib/server-api";

export const alt = "A verified expert on Trust Meet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = z.uuid().safeParse(id).success ? await serverApi<Expert>(`/experts/${id}`, 300) : null;
  const rate = item ? "₹" + item.rate_inr.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + "/min" : "Pay by the minute";
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      padding: 72, background: "linear-gradient(135deg, #0f3d33 0%, #19634e 60%, #2f8a6c 100%)", color: "#fff", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700 }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: "#fff", color: "#19634e", display: "flex",
          alignItems: "center", justifyContent: "center", fontSize: 32 }}>T</div>Trust Meet · Expert Sessions
      </div>
      <div style={{ display: "flex", gap: 44, alignItems: "center" }}>
        <div style={{ width: 190, height: 190, borderRadius: 999, background: "#e5f3ee", color: "#15523f", display: "flex",
          alignItems: "center", justifyContent: "center", fontSize: 96, fontWeight: 800, flexShrink: 0 }}>{(item?.name ?? "E").slice(0, 1)}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 30, opacity: 0.85 }}>{item ? `${item.category_label} · Verified` : "Verified experts"}</div>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>{item?.name ?? "Talk to an expert"}</div>
          <div style={{ fontSize: 34, opacity: 0.92, maxWidth: 820 }}>{item?.headline ?? "One-to-one video advice, by the minute."}</div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 32 }}>
        <span>{item ? `Speaks ${item.languages.slice(0, 3).join(", ")}` : "Wellness, careers, fitness and more"}</span>
        <span style={{ background: "#fff", color: "#19634e", padding: "12px 30px", borderRadius: 999, fontWeight: 800 }}>{rate}</span>
      </div>
    </div>,
    size,
  );
}
