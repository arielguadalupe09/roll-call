import type { Ref } from "react";

// Tarsi, the GAINS mascot: a Philippine tarsier in the school's cap. The
// drawing shared by every pose lives here (no hooks, so server pages can
// render it too); the interactive login version is tarsi.tsx.
// Cap and eyes use the palette tokens, so Admin -> Appearance recolors
// them. The fur tones are the mascot's own and don't follow the palette.
// Motion lives in globals.css (".tarsi ..."), all off under reduced motion.

export const FUR = "#b07a3c";
export const FACE = "#dcae6e";
export const CREAM = "#f1dcb0";
export const EAR = "#e9b48a";
export const OUTLINE = "#5a3a1c";
const LID = "#c99a5c";

function Paw({ cx, cy, r = 4.5 }: { cx: number; cy: number; r?: number }) {
  return <circle cx={cx} cy={cy} r={r} fill={CREAM} stroke={OUTLINE} strokeWidth={2} />;
}

/** Ears, head, face, eyes and cap, in a 240-wide box (head centred at 120,104). */
export function TarsiHead({
  eyes = "open",
  mouth = "smile",
  pupilsRef,
}: {
  eyes?: "open" | "closed";
  mouth?: "smile" | "grin" | "o";
  pupilsRef?: Ref<SVGGElement>;
}) {
  return (
    <g className="tarsi-head">
      <g className="tarsi-ear tarsi-ear-l">
        <ellipse cx={62} cy={62} rx={24} ry={30} transform="rotate(-24 62 62)" fill={FUR} stroke={OUTLINE} strokeWidth={3.5} />
        <ellipse cx={63} cy={65} rx={13} ry={19} transform="rotate(-24 63 65)" fill={EAR} />
      </g>
      <g className="tarsi-ear tarsi-ear-r">
        <ellipse cx={178} cy={62} rx={24} ry={30} transform="rotate(24 178 62)" fill={FUR} stroke={OUTLINE} strokeWidth={3.5} />
        <ellipse cx={177} cy={65} rx={13} ry={19} transform="rotate(24 177 65)" fill={EAR} />
      </g>
      <circle cx={120} cy={104} r={64} fill={FUR} stroke={OUTLINE} strokeWidth={3.5} />
      <ellipse cx={120} cy={112} rx={54} ry={48} fill={FACE} />

      {eyes === "open" ? (
        <g className="tarsi-eyes">
          {[94, 146].map((cx) => (
            <circle key={cx} cx={cx} cy={104} r={27} fill="#fffaf0" stroke={OUTLINE} strokeWidth={3} />
          ))}
          <g ref={pupilsRef}>
            {[97, 143].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy={106} r={20} fill="var(--gold)" />
                <circle cx={cx} cy={106} r={12} fill="var(--navy)" />
                <circle cx={cx - 6} cy={99} r={5} fill="#fff" />
                <circle cx={cx + 6} cy={112} r={2.2} fill="#fff" />
              </g>
            ))}
          </g>
        </g>
      ) : (
        <g>
          {[94, 146].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={104} r={27} fill={LID} stroke={OUTLINE} strokeWidth={3} />
              <path
                d={`M${cx - 20} 106 Q${cx} 120 ${cx + 20} 106`}
                fill="none"
                stroke={OUTLINE}
                strokeWidth={4}
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      )}

      <path d="M114 133 Q120 129 126 133 Q120 139 114 133 Z" fill={OUTLINE} />
      {mouth === "smile" && (
        <path d="M110 145 Q120 153 130 145" fill="none" stroke={OUTLINE} strokeWidth={3} strokeLinecap="round" />
      )}
      {mouth === "grin" && <path d="M107 143 Q120 162 133 143 Z" fill={OUTLINE} />}
      {mouth === "o" && <ellipse cx={120} cy={148} rx={5} ry={4} fill={OUTLINE} />}

      <g transform="rotate(-10 120 44)">
        <path d="M88 44 L152 44 L152 62 Q120 70 88 62 Z" fill="var(--navy-soft)" stroke="var(--navy)" strokeWidth={2.5} />
        <polygon points="120,22 182,38 120,54 58,38" fill="var(--navy)" stroke="var(--navy)" strokeWidth={2.5} strokeLinejoin="round" />
        <circle cx={120} cy={38} r={3.5} fill="var(--gold)" />
        <g className="tarsi-tassel">
          <path d="M120 38 L174 42 L176 70" fill="none" stroke="var(--gold)" strokeWidth={3} strokeLinecap="round" />
          <rect x={171} y={68} width={10} height={15} rx={3} fill="var(--gold)" />
        </g>
      </g>
    </g>
  );
}

/** Head only: the avatar (the assistant's button and chat header). Decorative. */
export function TarsiMark({ className = "", eyes = "open" }: { className?: string; eyes?: "open" | "closed" }) {
  return (
    <svg viewBox="30 6 180 180" aria-hidden="true" className={`tarsi tarsi-mark ${className}`}>
      <TarsiHead eyes={eyes} />
    </svg>
  );
}

function Arm({ d, hands }: { d: string; hands: [number, number][] }) {
  return (
    <g>
      <path d={d} fill="none" stroke={OUTLINE} strokeWidth={11} strokeLinecap="round" />
      <path d={d} fill="none" stroke={FUR} strokeWidth={6} strokeLinecap="round" />
      {hands.map(([cx, cy]) => (
        <Paw key={`${cx},${cy}`} cx={cx} cy={cy} />
      ))}
    </g>
  );
}

export type TarsiPose = "sleep" | "hello";

/** Whole Tarsi, for empty states. sleep: "nothing here yet"; hello: a
 *  welcome (waves once). Decorative: the words next to it carry the meaning. */
export function TarsiFigure({ pose = "sleep", className = "" }: { pose?: TarsiPose; className?: string }) {
  return (
    <svg viewBox="0 -22 250 282" aria-hidden="true" className={`tarsi tarsi-figure tarsi-${pose} ${className}`}>
      <g className="tarsi-body">
        <path
          d="M150 214 C 196 226 222 196 214 150 C 210 128 200 116 206 100"
          fill="none"
          stroke={OUTLINE}
          strokeWidth={10}
          strokeLinecap="round"
        />
        <path
          d="M150 214 C 196 226 222 196 214 150 C 210 128 200 116 206 100"
          fill="none"
          stroke={FUR}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        <ellipse cx={206} cy={94} rx={9} ry={13} fill={FUR} stroke={OUTLINE} strokeWidth={3} />
        <ellipse cx={120} cy={196} rx={46} ry={48} fill={FUR} stroke={OUTLINE} strokeWidth={3.5} />
        <ellipse cx={120} cy={204} rx={28} ry={32} fill={CREAM} />
        <ellipse cx={92} cy={240} rx={22} ry={10} fill={FUR} stroke={OUTLINE} strokeWidth={3} />
        <ellipse cx={148} cy={240} rx={22} ry={10} fill={FUR} stroke={OUTLINE} strokeWidth={3} />
        {[
          [76, 243],
          [86, 248],
          [97, 248],
          [143, 248],
          [154, 248],
          [164, 243],
        ].map(([cx, cy]) => (
          <Paw key={`${cx},${cy}`} cx={cx} cy={cy} />
        ))}
        <Arm d="M84 176 Q90 204 108 207" hands={[[111, 203], [114, 210], [107, 213]]} />
        {pose === "sleep" ? (
          <Arm d="M156 176 Q150 204 132 207" hands={[[129, 203], [126, 210], [133, 213]]} />
        ) : (
          <g className="tarsi-wave-arm">
            <Arm d="M158 174 Q190 166 194 124" hands={[[186, 114], [194, 108], [203, 112]]} />
          </g>
        )}
      </g>
      <TarsiHead eyes={pose === "sleep" ? "closed" : "open"} mouth={pose === "sleep" ? "o" : "smile"} />
      {pose === "sleep" && (
        <g fill="var(--navy)" fontFamily="Inter, system-ui, sans-serif" fontWeight={800}>
          <text className="tarsi-z tarsi-z-1" x={192} y={30} fontSize={30}>
            z
          </text>
          <text className="tarsi-z tarsi-z-2" x={220} y={4} fontSize={22}>
            z
          </text>
        </g>
      )}
    </svg>
  );
}
