"use client";

import { useEffect, useRef } from "react";
import { CREAM, FUR, OUTLINE, TarsiHead } from "./tarsi-art";

// Tarsi peeking over the top edge of a card (the login page). Its hands
// grip the edge at the bottom of the drawing (y ~172 of 184). The drawing
// itself is shared with the other poses in tarsi-art.tsx.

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
      <TarsiHead pupilsRef={pupilsRef} />

      <Hand cx={72} side="l" />
      <Hand cx={168} side="r" />
    </svg>
  );
}
