import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/constants";

export const alt = "CrashAI: find out how your AI agent breaks before attackers do";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const host = new URL(SITE_URL).host;
  const chips = ["Prompt injection", "Jailbreaks", "Data leaks", "Instruction hierarchy"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          backgroundColor: "#060912",
          backgroundImage:
            "radial-gradient(ellipse 900px 420px at 50% -10%, rgba(59,124,255,0.35), rgba(6,9,18,0) 70%)",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "linear-gradient(180deg, #60a0ff 0%, #2463eb 100%)",
            }}
          >
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2.75 5 5.6v5.65c0 4.35 2.95 8.1 7 9.5 4.05-1.4 7-5.15 7-9.5V5.6L12 2.75Z"
                stroke="#ffffff"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path d="m12.9 7-2.6 4.6h3.4L11.1 17" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div style={{ fontSize: 40, letterSpacing: -1 }}>CrashAI</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 72, lineHeight: 1.05, letterSpacing: -3 }}>Find out how your AI agent breaks</div>
          <div style={{ fontSize: 72, lineHeight: 1.05, letterSpacing: -3, color: "#93c2ff" }}>before attackers do</div>
          <div style={{ marginTop: 28, fontSize: 28, color: "#94a3b8" }}>
            Security testing and red teaming for AI agents and LLM apps
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {chips.map((chip) => (
              <div
                key={chip}
                style={{
                  display: "flex",
                  padding: "8px 18px",
                  borderRadius: 999,
                  border: "1px solid rgba(148,163,184,0.25)",
                  backgroundColor: "rgba(255,255,255,0.04)",
                  fontSize: 22,
                  color: "#cbd5e1",
                }}
              >
                {chip}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 22, color: "#738199" }}>{host}</div>
        </div>
      </div>
    ),
    size,
  );
}
