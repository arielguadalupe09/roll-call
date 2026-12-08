import { describe, expect, it } from "vitest";
import {
  contrast,
  CUSTOM_PALETTE_ID,
  DEFAULT_PALETTE_ID,
  DEFAULT_SCHOOL_PALETTE,
  DEFAULT_TOKENS,
  derivePalette,
  isHexColor,
  PALETTE_PRESETS,
  paletteCss,
  paletteWarnings,
  resolvePalette,
} from "./palettes";

describe("palettes", () => {
  it("the default palette is exactly globals.css and adds no CSS", () => {
    expect(resolvePalette(DEFAULT_SCHOOL_PALETTE)).toEqual(DEFAULT_TOKENS);
    expect(paletteCss(DEFAULT_TOKENS)).toBe("");
  });

  it("unknown or incomplete choices fall back to the default", () => {
    expect(resolvePalette({ palette: "nope", primaryColor: null, accentColor: null })).toEqual(DEFAULT_TOKENS);
    expect(resolvePalette({ palette: CUSTOM_PALETTE_ID, primaryColor: "#123456", accentColor: null })).toEqual(DEFAULT_TOKENS);
    expect(resolvePalette({ palette: CUSTOM_PALETTE_ID, primaryColor: "red", accentColor: "#ffcc00" })).toEqual(DEFAULT_TOKENS);
  });

  it("every preset keeps text readable (WCAG AA) and has no warnings", () => {
    for (const p of PALETTE_PRESETS.filter((x) => x.id !== DEFAULT_PALETTE_ID)) {
      const t = derivePalette(p.primary, p.accent);
      expect(contrast("#ffffff", t.navy), p.id).toBeGreaterThanOrEqual(7);
      expect(contrast(t.ink, t.paper), p.id).toBeGreaterThanOrEqual(7);
      for (const bg of ["#ffffff", t.paper]) {
        expect(contrast(t.muted, bg), p.id).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.slate, bg), p.id).toBeGreaterThanOrEqual(4.5);
      }
      for (const bg of ["#ffffff", t["gold-soft"]]) expect(contrast(t["warning-text"], bg), p.id).toBeGreaterThanOrEqual(4.5);
      expect(paletteWarnings(t), p.id).toEqual([]);
    }
  });

  it("a too-light main color is darkened until white text reads on it", () => {
    const t = derivePalette("#7fb3ff", "#ffcc00");
    expect(contrast("#ffffff", t.navy)).toBeGreaterThanOrEqual(7);
  });

  it("warns when the accent is too close to the main color", () => {
    expect(paletteWarnings(derivePalette("#14213d", "#1e2e52")).length).toBeGreaterThan(0);
  });

  it("custom colors are used, and the CSS overrides only what changed", () => {
    const t = resolvePalette({ palette: CUSTOM_PALETTE_ID, primaryColor: "#5C1A1B", accentColor: "#E0B43C" });
    expect(t.navy).toBe("#5c1a1b");
    expect(t.gold).toBe("#e0b43c");
    const css = paletteCss(t);
    expect(css.startsWith("html:root{")).toBe(true);
    expect(css).toContain("--navy:#5c1a1b");
    expect(css).not.toContain("--card");
  });

  it("validates hex colors", () => {
    expect(isHexColor("#a1B2c3")).toBe(true);
    expect(isHexColor("#abc")).toBe(false);
    expect(isHexColor("blue")).toBe(false);
    expect(isHexColor(null)).toBe(false);
  });
});
