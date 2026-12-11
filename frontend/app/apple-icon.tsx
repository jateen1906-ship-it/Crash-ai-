import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(180deg, #ff7f55 0%, #ec4514 100%)",
        }}
      >
        <svg width="112" height="112" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2.75 5 5.6v5.65c0 4.35 2.95 8.1 7 9.5 4.05-1.4 7-5.15 7-9.5V5.6L12 2.75Z"
            stroke="#07080c"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="m12.9 7-2.6 4.6h3.4L11.1 17" stroke="#07080c" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
