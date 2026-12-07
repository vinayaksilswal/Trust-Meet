import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

// Link previews on WhatsApp, LinkedIn, X and Facebook. A PNG works everywhere,
// unlike WebP, and as a root file it also covers pages that set their own openGraph.
export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      padding: "72px 80px", background: "linear-gradient(135deg, #102d2b 0%, #19634e 100%)", color: "#ffffff", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, background: "#ffffff", color: "#19634e", display: "flex",
          alignItems: "center", justifyContent: "center", fontSize: 34, fontWeight: 800 }}>TM</div>
        <div style={{ fontSize: 40, fontWeight: 700 }}>{site.name}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>{site.tagline}</div>
        <div style={{ fontSize: 34, color: "#cfe5dd", lineHeight: 1.3 }}>Random video, voice and text chat for adults in India.</div>
      </div>
      <div style={{ display: "flex", gap: 16, fontSize: 26 }}>
        {["Free to start", "18+ only", "Report & block in every call"].map(label => (
          <div key={label} style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: "rgba(255,255,255,0.14)" }}>{label}</div>
        ))}
      </div>
    </div>,
    size,
  );
}
