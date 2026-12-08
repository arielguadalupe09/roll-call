// School color palettes (migration 0053). GAINS ships navy + gold; a school
// admin can switch every page -- teacher app, student portal, printed cards
// -- to a preset or to the school's own two brand colors in Admin ->
// Appearance. A palette is only values for the theme tokens in
// app/globals.css (navy, gold, ...), so no component knows about it; the
// root layout writes the chosen values over the defaults (paletteCss).
//
// Client-safe: no server imports.

export type ThemeToken =
  | "navy"
  | "navy-soft"
  | "slate"
  | "slate-light"
  | "gold"
  | "gold-soft"
  | "paper"
  | "ink"
  | "muted"
  | "line"
  | "warning"
  | "warning-text"
  | "chart-good"
  | "chart-warning"
  | "chart-critical";

export type PaletteTokens = Record<ThemeToken, string>;

// The defaults, exactly as app/globals.css declares them.
export const DEFAULT_TOKENS: PaletteTokens = {
  navy: "#14213d",
  "navy-soft": "#1e2e52",
  slate: "#3d5a80",
  "slate-light": "#e7edf5",
  gold: "#c9a227",
  "gold-soft": "#f3e8c4",
  paper: "#f5f6f8",
  ink: "#1c2333",
  muted: "#5b6472",
  line: "#dce1e8",
  warning: "#c9a227",
  "warning-text": "#836919",
  "chart-good": "#14213d",
  "chart-warning": "#14213d",
  "chart-critical": "#c9a227",
};

export const DEFAULT_PALETTE_ID = "navy-gold";
export const CUSTOM_PALETTE_ID = "custom";

export type PalettePreset = { id: string; name: string; primary: string; accent: string };

// Presets: the main color (sidebar, buttons, headings) and the accent
// (highlights, gold buttons, "needs attention"). Everything else is derived.
export const PALETTE_PRESETS: PalettePreset[] = [
  { id: DEFAULT_PALETTE_ID, name: "Navy & Gold", primary: "#14213d", accent: "#c9a227" },
  { id: "teal-yellow", name: "Teal & Yellow", primary: "#023a3c", accent: "#f2c14e" },
  { id: "maroon-gold", name: "Maroon & Gold", primary: "#5c1a1b", accent: "#e0b43c" },
  { id: "green-gold", name: "Forest Green & Gold", primary: "#14452f", accent: "#d9ae3a" },
  { id: "blue-orange", name: "Royal Blue & Orange", primary: "#1d3a8a", accent: "#f0a43a" },
  { id: "purple-gold", name: "Purple & Gold", primary: "#3b1f5e", accent: "#e3b341" },
];

export type SchoolPalette = { palette: string; primaryColor: string | null; accentColor: string | null };

export const DEFAULT_SCHOOL_PALETTE: SchoolPalette = { palette: DEFAULT_PALETTE_ID, primaryColor: null, accentColor: null };

// ---------- color math ----------

export function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim());
}

type Rgb = [number, number, number];
const toRgb = (hex: string): Rgb => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
const toHex = (rgb: Rgb) => "#" + rgb.map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, "0")).join("");

/** `a` mixed with `b`, `t` = share of `a` (0..1). */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a), y = toRgb(b);
  return toHex([0, 1, 2].map((i) => x[i] * t + y[i] * (1 - t)) as Rgb);
}

function luminance(hex: string): number {
  const c = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG contrast ratio between two colors (1..21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Darkens `hex` toward black until it reaches `ratio` against every background. */
export function darkenFor(hex: string, ratio: number, backgrounds: string[]): string {
  let c = hex;
  for (let i = 0; i < 40 && backgrounds.some((bg) => contrast(c, bg) < ratio); i++) c = mix(c, "#000000", 0.94);
  return c;
}

// ---------- palettes ----------

/**
 * Every theme token from a school's two brand colors. The main color is
 * darkened if white text on it would be hard to read; the text variants
 * (slate, muted, warning-text) are darkened until they pass WCAG AA (4.5:1)
 * on white and on the page background.
 */
export function derivePalette(primary: string, accent: string): PaletteTokens {
  const navy = darkenFor(primary.toLowerCase(), 7, ["#ffffff"]);
  const gold = accent.toLowerCase();
  const paper = mix(navy, "#ffffff", 0.04);
  const goldSoft = mix(gold, "#ffffff", 0.25);
  return {
    navy,
    "navy-soft": mix(navy, "#ffffff", 0.86),
    slate: darkenFor(mix(navy, "#ffffff", 0.7), 4.5, ["#ffffff", paper]),
    "slate-light": mix(navy, "#ffffff", 0.1),
    gold,
    "gold-soft": goldSoft,
    paper,
    ink: mix(navy, "#000000", 0.75),
    muted: darkenFor(mix(navy, "#8a8f96", 0.25), 4.5, ["#ffffff", paper]),
    line: mix(navy, "#ffffff", 0.12),
    warning: gold,
    "warning-text": darkenFor(gold, 4.5, ["#ffffff", goldSoft, mix(gold, "#ffffff", 0.15)]),
    "chart-good": navy,
    "chart-warning": navy,
    "chart-critical": gold,
  };
}

/** The tokens a school's saved choice stands for (unknown or incomplete choices fall back to the default). */
export function resolvePalette(p: SchoolPalette): PaletteTokens {
  if (p.palette === CUSTOM_PALETTE_ID && isHexColor(p.primaryColor) && isHexColor(p.accentColor))
    return derivePalette(p.primaryColor, p.accentColor);
  if (p.palette === DEFAULT_PALETTE_ID) return DEFAULT_TOKENS;
  const preset = PALETTE_PRESETS.find((x) => x.id === p.palette);
  return preset ? derivePalette(preset.primary, preset.accent) : DEFAULT_TOKENS;
}

/** Readability problems with a palette, as sentences for the admin (empty = fine). */
export function paletteWarnings(t: PaletteTokens): string[] {
  const out: string[] = [];
  // Gold buttons (e.g. Print QR codes) put main-color text on the accent.
  if (contrast(t.navy, t.gold) < 4.5) out.push("Text on accent-colored buttons may be hard to read. Pick a lighter accent or a darker main color.");
  if (contrast(t.gold, t.navy) < 2) out.push("The accent barely stands out on the sidebar. Pick an accent that contrasts more with the main color.");
  return out;
}

/** CSS overriding the default tokens, or "" for the default palette. */
export function paletteCss(t: PaletteTokens): string {
  const changed = (Object.keys(t) as ThemeToken[]).filter((k) => t[k] !== DEFAULT_TOKENS[k]);
  if (!changed.length) return "";
  // html:root outranks globals.css's :root whatever order they load in.
  return `html:root{${changed.map((k) => `--${k}:${t[k]}`).join(";")}}`;
}
