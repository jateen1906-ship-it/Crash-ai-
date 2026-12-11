/*
 * The landing page's "dusk" palette: warm attack colours sliding into cool defence
 * colours, like a sky going from sunset to night. Every gradient on the page is a
 * slice of one of these ramps, so the colours always belong together.
 */
export const DUSK = ["#f6c35b", "#ff8a5c", "#ff5d8f", "#c47bff", "#7b8cff"];

export const TONES = {
  /** gold into ember */
  sun: ["#f6c35b", "#ff8a5c"],
  /** gold through ember and rose into orchid */
  sunset: ["#f6c35b", "#ff8a5c", "#ff5d8f", "#c47bff"],
  /** ember through rose into orchid */
  bloom: ["#ff8a5c", "#ff5d8f", "#c47bff"],
  /** azure into aqua */
  tide: ["#6f9bff", "#3fd6c6"],
  /** orchid into azure */
  orchid: ["#c47bff", "#7b8cff"],
  /** the whole sky */
  dusk: DUSK,
} as const;

export type Tone = keyof typeof TONES;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colour at position t (0 to 1) along a ramp. */
export function colorAt(stops: readonly string[], t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i;
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  const mix = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${mix[0]} ${mix[1]} ${mix[2]})`;
}

/**
 * A text gradient for one piece of a longer phrase, so a phrase split into separate
 * words still reads as one continuous gradient.
 */
export function gradientSlice(stops: readonly string[], from: number, to: number): string {
  return `linear-gradient(95deg, ${colorAt(stops, from)}, ${colorAt(stops, (from + to) / 2)}, ${colorAt(stops, to)})`;
}

/** Splits [0, 1] across words in proportion to their length. */
export function wordSlices(words: string[]): [number, number][] {
  const total = words.reduce((n, w) => n + w.length + 1, 0);
  let at = 0;
  return words.map((w) => {
    const from = at / total;
    at += w.length + 1;
    return [from, at / total];
  });
}
