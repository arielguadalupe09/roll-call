"use client";

import { useEffect, useRef } from "react";

// Tarsi, the GAINS mascot: a Philippine tarsier in the school's cap.
// This is the "peeking" pose, drawn to sit on the top edge of a card. Its
// hands grip the edge at the bottom of the drawing (y ~172 of 184).
// Cap and eyes use the palette tokens, so Admin -> Appearance recolors
// them. The fur tones are the mascot's own and don't follow the palette.
// The motion lives in globals.css (".tarsi ..."), and all of it is off
// under prefers-reduced-motion.

const FUR = "#b07a3c";
const FACE = "#dcae6e";
const CREAM = "#f1dcb0";
const EAR = "#e9b48a";
const OUTLINE = "#5a3a1c";

export type TarsiMood = "idle" | "watching" | "shy" | "peek";

type Props = {
  /** idle: looks at the pointer. watching: follows `progress` along a
   *  field. shy: both hands over its eyes. peek: one hand down. */
  mood?: TarsiMood;
  /** 0..1, how far along the watched field the text has got. */
  progress?: number;
  className?: string;
};

const MAX_LOOK = 5;

function Hand({ cx, side }: { cx: number; side: "l" | "r" }) {
  return (
    <g className={`tarsi-hand tarsi-hand-${side}`}>
      <g className={side === "r" ? "tarsi-wave" : undefined}>
        <ellipse cx={cx} cy={174} rx={17} ry={10} fill={FUR} stroke={OUTLINE} strokeWidth={3} />
        {[-12, 0, 12].map((dx) => (
          <circle
            key={dx}
            cx={cx + dx}
            cy={dx === 0 ? 166 : 169}
            r={5}
            fill={CREAM}
            stroke={OUTLINE}
            strokeWidth={2}
          />
        ))}
      </g>
    </g>
  );
}

function Eye({ cx }: { cx: number }) {
  return <circle cx={cx} cy={104} r={27} fill="#fffaf0" stroke={OUTLINE} strokeWidth={3} />;
}

export default function Tarsi({ mood = "idle", progress = 0, className = "" }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  const moodRef = useRef(mood);
  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  function look(dx: number, dy: number) {
    pupilsRef.current?.setAttribute("transform", `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`);
  }

  // Watching a field: eyes move left to right along it, looking down.
  useEffect(() => {
    if (mood !== "watching") return;
    const p = Math.min(1, Math.max(0, progress));
    look(-MAX_LOOK + p * 2 * MAX_LOOK, 4);
  }, [mood, progress]);

  // Otherwise the eyes follow the pointer.
  useEffect(() => {
    let frame = 0;
    function onMove(e: PointerEvent) {
      if (moodRef.current === "watching") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const svg = svgRef.current;
        if (!svg) return;
        const box = svg.getBoundingClientRect();
        const x = e.clientX - (box.left + box.width / 2);
        const y = e.clientY - (box.top + box.height * 0.55);
        const dist = Math.hypot(x, y) || 1;
        const reach = Math.min(1, dist / 240) * MAX_LOOK;
        look((x / dist) * reach, (y / dist) * reach);
      });
    }
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 240 184"
      role="img"
      aria-label="Tarsi, the GAINS mascot"
      className={`tarsi tarsi-${mood} ${className}`}
    >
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

        <g className="tarsi-eyes">
          <Eye cx={94} />
          <Eye cx={146} />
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

        <path d="M114 133 Q120 129 126 133 Q120 139 114 133 Z" fill={OUTLINE} />
        <path
          className="tarsi-mouth"
          d="M110 145 Q120 153 130 145"
          fill="none"
          stroke={OUTLINE}
          strokeWidth={3}
          strokeLinecap="round"
        />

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

      <Hand cx={72} side="l" />
      <Hand cx={168} side="r" />
    </svg>
  );
}
