import { ImageResponse } from "next/og";
import { FAMILIES } from "@/components/marketing/landing-data";
import { SITE_URL } from "@/lib/constants";

export const alt = "CrashAI: security testing for AI agents. We break AI agents on purpose.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const HEADLINE = "We break AI agents";
const HEADLINE_ACCENT = "on purpose.";
const SUBLINE = "Security testing for AI agents. Every failure comes with the exact prompt, the reply and a fix.";

type OgWeight = 400 | 500 | 600;
type OgFont = { name: string; data: ArrayBuffer; weight: OgWeight; style: "normal" };

/**
 * Fetches only the glyphs we draw, as TTF (the image renderer can't read woff2).
 * Any failure returns an empty list, and the image falls back to the built-in font.
 */
async function loadGoogleFont(family: string, axes: string, text: string): Promise<OgFont[]> {
  try {
    const glyphs = Array.from(new Set(text)).join("");
    const query = `family=${family.replaceAll(" ", "+")}:${axes}&text=${encodeURIComponent(glyphs)}`;
    const cssResponse = await fetch(`https://fonts.googleapis.com/css2?${query}`, { signal: AbortSignal.timeout(8000) });
    if (!cssResponse.ok) return [];
    const faces = (await cssResponse.text()).split("@font-face").slice(1);

    const fonts = await Promise.all(
      faces.map(async (face): Promise<OgFont | null> => {
        const url = face.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype)['"]\)/)?.[1];
        if (!url) return null;
        const fontResponse = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!fontResponse.ok) return null;
        return {
          name: family,
          data: await fontResponse.arrayBuffer(),
          weight: snapWeight(Number(face.match(/font-weight:\s*(\d+)/)?.[1] ?? 400)),
          style: "normal",
        };
      }),
    );
    return fonts.filter((font): font is OgFont => font !== null);
  } catch {
    return [];
  }
}

function snapWeight(w: number): OgWeight {
  if (w >= 600) return 600;
  return w >= 500 ? 500 : 400;
}

export default async function OpengraphImage() {
  const host = new URL(SITE_URL).host;
  const labels = FAMILIES.map((family) => ({ text: family.name.toUpperCase(), accent: family.accent }));

  const [display, sans] = await Promise.all([
    // Condensed, as on the site: width 75, optical size 96.
    loadGoogleFont("Bricolage Grotesque", "opsz,wdth,wght@96,75,600", HEADLINE + HEADLINE_ACCENT),
    loadGoogleFont("IBM Plex Sans", "wght@400;500", ["CrashAI", SUBLINE, host, ...labels.map((label) => label.text)].join("")),
  ]);
  const fonts = [...display, ...sans];
  // The fallback font is much wider than the condensed display face, so the headline shrinks to stay on two lines.
  const headlineSize = display.length > 0 ? 116 : 80;

  const layer = { position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex" } as const;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#07080c",
          color: "#f4f5f7",
          fontFamily: "IBM Plex Sans",
        }}
      >
        {/* Light: a hot ember source on the right, a cool azure wash from the top left. */}
        <div style={{ ...layer, backgroundImage: "radial-gradient(ellipse 860px 600px at 96% 14%, rgba(255,98,54,0.42), rgba(7,8,12,0) 72%)" }} />
        <div style={{ ...layer, backgroundImage: "radial-gradient(ellipse 420px 280px at 92% 12%, rgba(255,160,127,0.38), rgba(7,8,12,0) 70%)" }} />
        <div style={{ ...layer, backgroundImage: "radial-gradient(ellipse 780px 440px at 0% 0%, rgba(111,155,255,0.22), rgba(7,8,12,0) 70%)" }} />
        <div style={{ ...layer, backgroundImage: "radial-gradient(ellipse 620px 420px at 70% 108%, rgba(196,123,255,0.24), rgba(7,8,12,0) 70%)" }} />
        <div style={{ ...layer, backgroundImage: "radial-gradient(ellipse 520px 360px at 18% 110%, rgba(255,93,143,0.16), rgba(7,8,12,0) 70%)" }} />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            padding: "60px 80px 58px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 13,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "linear-gradient(180deg, #ff7f55 0%, #ec4514 100%)",
                }}
              >
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 2.75 5 5.6v5.65c0 4.35 2.95 8.1 7 9.5 4.05-1.4 7-5.15 7-9.5V5.6L12 2.75Z"
                    stroke="#07080c"
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <path d="m12.9 7-2.6 4.6h3.4L11.1 17" stroke="#07080c" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontSize: 34, fontWeight: 500, letterSpacing: -0.6 }}>CrashAI</div>
            </div>
            <div style={{ fontSize: 20, color: "#6b7487" }}>{host}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                fontFamily: "Bricolage Grotesque",
                fontWeight: 600,
                fontSize: headlineSize,
                lineHeight: 1,
                letterSpacing: -2.5,
              }}
            >
              <div style={{ display: "flex" }}>{HEADLINE}</div>
              <div
                style={{
                  display: "flex",
                  alignSelf: "flex-start",
                  color: "transparent",
                  backgroundImage: "linear-gradient(90deg, #f6c35b 0%, #ff8a5c 35%, #ff5d8f 70%, #c47bff 100%)",
                  backgroundClip: "text",
                }}
              >
                {HEADLINE_ACCENT}
              </div>
            </div>
            <div style={{ display: "flex", marginTop: 30, maxWidth: 700, fontSize: 26, lineHeight: 1.4, color: "#9aa3b5" }}>
              {SUBLINE}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                height: 1,
                width: "100%",
                backgroundImage:
                  "linear-gradient(90deg, rgba(246,195,91,0.75) 0%, rgba(255,93,143,0.6) 22%, rgba(196,123,255,0.4) 42%, rgba(255,255,255,0.09) 62%, rgba(255,255,255,0.09) 100%)",
              }}
            />
            <div style={{ display: "flex", marginTop: 24, gap: 34 }}>
              {labels.map((label) => (
                <div
                  key={label.text}
                  style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 16, fontWeight: 500, letterSpacing: 2, color: "#8a93a6" }}
                >
                  <div style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: label.accent }} />
                  {label.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, ...(fonts.length > 0 ? { fonts } : {}) },
  );
}
