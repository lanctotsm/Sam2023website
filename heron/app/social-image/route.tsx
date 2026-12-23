import { ImageResponse } from "next/og";
import { getSiteIdentity } from "@/lib/siteIdentity";
import { siteUrl } from "@/lib/site-metadata";

export async function GET() {
  const identity = await getSiteIdentity();
  const host = siteUrl().replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column",
        justifyContent: "center", padding: "90px", background: "#f7f0e4", color: "#480903",
        borderBottom: "18px solid #a66343"
      }}>
        <div style={{ fontSize: 24, letterSpacing: 4, marginBottom: 32 }}>{host.toUpperCase()}</div>
        <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.1 }}>{identity.name}</div>
        <div style={{ fontSize: 36, marginTop: 28 }}>{identity.title === identity.name ? "Personal site" : identity.title}</div>
        <div style={{ fontSize: 24, marginTop: 48, color: "#6a6352" }}>{identity.description}</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "no-cache, must-revalidate" } }
  );
}
