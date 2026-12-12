"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/app/_components/toast";
import Button from "@/app/_components/button";
import { Input } from "@/app/_components/input";
import {
  CUSTOM_PALETTE_ID,
  DEFAULT_PALETTE_ID,
  DEFAULT_TOKENS,
  isHexColor,
  PALETTE_PRESETS,
  paletteWarnings,
  resolvePalette,
  type PaletteTokens,
  type SchoolPalette,
  type ThemeToken,
} from "@/lib/palettes";

// Shows the chosen palette on this page right away by setting the theme
// tokens inline on <html> (which outranks the saved palette's stylesheet);
// cleared again on save, or when leaving the page without saving.
function previewOnPage(tokens: PaletteTokens | null) {
  const root = document.documentElement;
  for (const k of Object.keys(DEFAULT_TOKENS) as ThemeToken[]) {
    if (tokens) root.style.setProperty(`--${k}`, tokens[k]);
    else root.style.removeProperty(`--${k}`);
  }
}

function Swatches({ t }: { t: PaletteTokens }) {
  return (
    <div className="flex h-16 overflow-hidden rounded-lg border border-line" aria-hidden="true">
      <div className="flex w-1/3 flex-col justify-end gap-1 p-2" style={{ background: t.navy }}>
        <span className="h-1.5 w-6 rounded-full" style={{ background: t.gold }} />
        <span className="h-1.5 w-8 rounded-full bg-white/40" />
      </div>
      <div className="flex flex-1 flex-col justify-center gap-1.5 px-3" style={{ background: t.paper }}>
        <span className="h-2 w-16 rounded-full" style={{ background: t.ink }} />
        <div className="flex gap-1.5">
          <span className="h-4 w-10 rounded" style={{ background: t.navy }} />
          <span className="h-4 w-10 rounded" style={{ background: t.gold }} />
          <span className="h-4 w-6 rounded" style={{ background: t.slate }} />
        </div>
      </div>
    </div>
  );
}

export default function AppearanceClient({ saved }: { saved: SchoolPalette }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [palette, setPalette] = useState(saved.palette);
  const [primary, setPrimary] = useState(saved.primaryColor ?? "#14213d");
  const [accent, setAccent] = useState(saved.accentColor ?? "#c9a227");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const customReady = isHexColor(primary) && isHexColor(accent);
  const choice: SchoolPalette = { palette, primaryColor: primary, accentColor: accent };
  const tokens = useMemo(
    () => resolvePalette({ palette, primaryColor: primary, accentColor: accent }),
    [palette, primary, accent],
  );
  const changed =
    palette !== saved.palette ||
    (palette === CUSTOM_PALETTE_ID && (primary !== saved.primaryColor || accent !== saved.accentColor));
  const warnings = palette === CUSTOM_PALETTE_ID && customReady ? paletteWarnings(tokens) : [];

  // Live preview while choosing; dropped when leaving the page.
  useEffect(() => {
    previewOnPage(changed && (palette !== CUSTOM_PALETTE_ID || customReady) ? tokens : null);
  }, [tokens, changed, palette, customReady]);
  useEffect(() => () => previewOnPage(null), []);

  async function save() {
    setSaving(true);
    setError(null);
    const res = await fetch("/api/admin/palette", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(choice),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't save the colors.");
      return;
    }
    showToast("Colors saved for everyone");
    router.refresh();
  }

  function reset() {
    setPalette(saved.palette);
    setPrimary(saved.primaryColor ?? "#14213d");
    setAccent(saved.accentColor ?? "#c9a227");
    setError(null);
  }

  const option = (id: string, name: string, t: PaletteTokens, note?: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setPalette(id)}
      aria-pressed={palette === id}
      className={`flex flex-col gap-3 rounded-[14px] border bg-card p-4 text-left transition ${
        palette === id ? "border-navy ring-2 ring-navy" : "border-line hover:border-slate"
      }`}
    >
      <Swatches t={t} />
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">{name}</span>
        {saved.palette === id && <span className="text-xs font-medium text-muted">In use</span>}
      </span>
      {note && <span className="-mt-2 text-xs text-muted">{note}</span>}
    </button>
  );

  return (
    <div className="mt-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PALETTE_PRESETS.map((p) =>
          option(
            p.id,
            p.name,
            resolvePalette({ palette: p.id, primaryColor: null, accentColor: null }),
            p.id === DEFAULT_PALETTE_ID ? "GAINS default" : undefined,
          ),
        )}
        {option(
          CUSTOM_PALETTE_ID,
          "Your school's colors",
          customReady ? resolvePalette({ palette: CUSTOM_PALETTE_ID, primaryColor: primary, accentColor: accent }) : DEFAULT_TOKENS,
          "Pick a main color and an accent",
        )}
      </div>

      {palette === CUSTOM_PALETTE_ID && (
        <section className="mt-6 rounded-[14px] border border-line/70 bg-card shadow-card p-5">
          <h2 className="text-lg font-semibold text-ink">Your school&apos;s colors</h2>
          <p className="mt-0.5 text-sm text-muted">
            The main color is used for the side menu, buttons and headings; the accent for highlights. GAINS works out
            the lighter and darker shades, and keeps text readable.
          </p>
          <div className="mt-4 flex flex-wrap gap-6">
            {(
              [
                ["Main color", primary, setPrimary],
                ["Accent", accent, setAccent],
              ] as const
            ).map(([label, value, set]) => (
              <label key={label} className="flex flex-col gap-1 text-sm text-ink">
                {label}
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    value={isHexColor(value) ? value : "#000000"}
                    onChange={(e) => set(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded border border-line bg-card p-0.5"
                    aria-label={`${label} picker`}
                  />
                  <Input
                    value={value}
                    onChange={(e) => set(e.target.value.trim())}
                    className="!w-28 font-mono"
                    maxLength={7}
                    aria-label={`${label} hex code`}
                  />
                </span>
              </label>
            ))}
          </div>
          {!customReady && <p className="mt-3 text-sm text-danger">Enter both colors as #rrggbb, e.g. #5c1a1b.</p>}
          {warnings.map((w) => (
            <p key={w} className="mt-3 rounded-lg bg-gold-soft px-3 py-2 text-sm text-warning-text">
              {w}
            </p>
          ))}
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={!changed || saving || (palette === CUSTOM_PALETTE_ID && !customReady)}>
          {saving ? "Saving..." : "Save for everyone"}
        </Button>
        {changed && (
          <Button variant="secondary" onClick={reset}>
            Cancel
          </Button>
        )}
        <p className="text-sm text-muted">
          {changed ? "Previewing on this page only. Save to apply it everywhere." : "This is what everyone sees now."}
        </p>
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
