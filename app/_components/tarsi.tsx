"use client";

import { useEffect, useRef } from "react";
import { CREAM, FUR, OUTLINE, TarsiFigure, TarsiHead, TarsiMark } from "./tarsi-art";

// Tarsi climbing a bamboo stalk, with eyes that follow the pointer (the
// login page's navy panel). The drawing of the head is shared with the
// other poses in tarsi-art.tsx.

const MAX_LOOK = 5;

/** Moves the pupils (via `look`) toward the pointer. `anchorY` is where
 *  the eyes sit in `targetRef`'s box, 0 = top, 1 = bottom. */
function usePointerLook(
  targetRef: React.RefObject<Element | null>,
  look: (dx: number, dy: number) => void,
  paused: () => boolean,
  anchorY: number,
) {
  const lookRef = useRef(look);
  const pausedRef = useRef(paused);
  useEffect(() => {
    lookRef.current = look;
    pausedRef.current = paused;
  });
  useEffect(() => {
    let frame = 0;
    function onMove(e: PointerEvent) {
      if (pausedRef.current()) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = targetRef.current;
        if (!el) return;
        const box = el.getBoundingClientRect();
        const x = e.clientX - (box.left + box.width / 2);
        const y = e.clientY - (box.top + box.height * anchorY);
        const dist = Math.hypot(x, y) || 1;
        const reach = Math.min(1, dist / 240) * MAX_LOOK;
        lookRef.current((x / dist) * reach, (y / dist) * reach);
      });
    }
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [targetRef, anchorY]);
}

const BAMBOO = "#6f9a4b";
const BAMBOO_LIGHT = "#8fbd66";
const BAMBOO_DARK = "#4f7434";
const LEAF = "#7fae55";

function Leaf({ d, className = "" }: { d: string; className?: string }) {
  return (
    <path
      className={`tarsi-leaf ${className}`}
      d={d}
      fill={LEAF}
      stroke={BAMBOO_DARK}
      strokeWidth={1.5}
    />
  );
}

// The speech bubble's outline, drawn three times with small differences.
// Showing them in turn makes the line "boil" like a hand-drawn cartoon.
const BUBBLE_JITTER = [
  [0, 0, 0, 0, 0, 0],
  [1.5, -1, 1, -1.2, 1, 1.4],
  [-1, 1.2, -1.4, 1, -1.2, -0.8],
];

function bubblePath([a, b, c, d, e, f]: number[]) {
  return [
    `M${16 + a} ${5 + b}`,
    `Q${100 + c} ${2 + b} ${184 + d} ${5 + a}`,
    `Q${197 + e} ${6} ${196 + d} ${22 + c}`,
    `L${195 + f} ${86 + e}`,
    `Q${196 + c} ${101 + f} ${182 + b} ${101 + a}`,
    `L${120 + e} ${102 + c}`,
    `L${102 + a} ${127 + f}`,
    `L${96 + b} ${102 + d}`,
    `L${18 + f} ${101 + e}`,
    `Q${4 + d} ${100 + a} ${5 + c} ${86 + b}`,
    `L${4 + e} ${20 + f}`,
    `Q${4 + b} ${5 + d} ${16 + a} ${5 + b}`,
    "Z",
  ].join(" ");
}

// The same bubble with its tail on the left, for Tarsi standing beside it.
function bubblePathLeft([a, b, c, d, e, f]: number[]) {
  return [
    `M${22 + a} ${5 + b}`,
    `Q${110 + c} ${2 + b} ${184 + d} ${5 + a}`,
    `Q${197 + e} ${6} ${196 + d} ${20 + c}`,
    `L${195 + f} ${90 + e}`,
    `Q${196 + c} ${105 + f} ${182 + b} ${105 + a}`,
    `L${24 + f} ${104 + e}`,
    `Q${11 + d} ${104 + a} ${11 + c} ${92 + b}`,
    `L${11 + e} ${68 + d}`,
    `L${-5 + a} ${76 + f}`,
    `L${11 + b} ${52 + c}`,
    `L${11 + e} ${20 + f}`,
    `Q${11 + b} ${5 + d} ${22 + a} ${5 + b}`,
    "Z",
  ].join(" ");
}

export function SketchBubble({ tail = "down" }: { tail?: "down" | "left" }) {
  return (
    <svg
      viewBox={tail === "down" ? "0 0 200 130" : "0 0 200 110"}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full overflow-visible"
    >
      {BUBBLE_JITTER.map((jitter, i) => {
        const d = tail === "down" ? bubblePath(jitter) : bubblePathLeft(jitter);
        return (
          <g key={i} className={`tarsi-boil tarsi-boil-${i}`}>
            <path
              d={d}
              transform="translate(3 2.5)"
              fill="none"
              stroke={OUTLINE}
              strokeWidth={1.2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              opacity={0.55}
            />
            <path
              d={d}
              fill="#fff"
              stroke={OUTLINE}
              strokeWidth={2.6}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Tarsi saying something: Tarsi on the left, a hand-drawn speech bubble
 *  on the right. figure = whole Tarsi waving; mark = just its head. */
export function TarsiSays({
  children,
  avatar = "figure",
  className = "",
}: {
  children: React.ReactNode;
  avatar?: "figure" | "mark";
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1 ${className}`}>
      {avatar === "figure" ? (
        <TarsiFigure pose="hello" className="h-24 w-[85px] shrink-0" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gold-soft">
          <TarsiMark className="h-12 w-12" />
        </span>
      )}
      <div className="tarsi-bubble min-w-0 flex-1">
        <div className="relative py-3 pl-6 pr-4 text-sm text-ink">
          <SketchBubble tail="left" />
          <div className="relative">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Tarsi clinging to a bamboo stalk that sways: decoration for the navy
 *  side of the login page. The stalk runs the full height of the drawing. */
export function TarsiOnBamboo({ className = "" }: { className?: string }) {
  const headRef = useRef<SVGGElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  usePointerLook(
    headRef,
    (dx, dy) =>
      pupilsRef.current?.setAttribute(
        "transform",
        `translate(${dx.toFixed(2)} ${dy.toFixed(2)})`,
      ),
    () => false,
    0.55,
  );

  // The wrapper keeps the drawing's 220:900 shape, so the speech bubble can
  // be placed in percentages of it and stays on Tarsi's head at any height.
  return (
    <div className={`aspect-[220/900] ${className}`}>
      <div className="tarsi-bubble absolute bottom-[65%] left-[6%] w-[200px]">
        <div className="tarsi-bubble-float relative px-4 pb-9 pt-3">
          <SketchBubble />
          <p className="relative text-sm font-bold text-ink">Hi! I&apos;m Tarsi.</p>
          <p className="relative mt-0.5 text-balance text-xs leading-snug text-ink/75">
            I can help you find your way around GAINS: attendance, grades and more.
          </p>
        </div>
      </div>
      <svg
        viewBox="0 0 220 900"
        aria-hidden="true"
        className="tarsi tarsi-bamboo h-full w-full"
      >
        <g className="tarsi-stalk">
          <rect x={40} y={-20} width={26} height={940} fill={BAMBOO} />
          <rect
            x={45}
            y={-20}
            width={6}
            height={940}
            fill={BAMBOO_LIGHT}
            opacity={0.7}
          />
          {[120, 270, 420, 570, 720, 870].map((y) => (
            <rect
              key={y}
              x={37}
              y={y}
              width={32}
              height={7}
              rx={3}
              fill={BAMBOO_DARK}
            />
          ))}
          <Leaf d="M40 123 Q12 112 2 78 Q30 88 40 123 Z" />
          <Leaf
            className="tarsi-leaf-2"
            d="M40 128 Q14 138 0 168 Q30 162 40 128 Z"
          />
          <Leaf d="M66 273 Q96 256 108 224 Q76 236 66 273 Z" />
          <Leaf
            className="tarsi-leaf-2"
            d="M40 573 Q10 562 0 528 Q30 538 40 573 Z"
          />
          <Leaf d="M66 723 Q98 712 110 680 Q78 690 66 723 Z" />
          <Leaf
            className="tarsi-leaf-2"
            d="M40 726 Q14 740 4 770 Q32 762 40 726 Z"
          />

          <g className="tarsi-climber">
            <path
              className="tarsi-tail"
              d="M152 500 C 174 560 156 620 168 690 C 173 720 164 742 170 762"
              fill="none"
              stroke={OUTLINE}
              strokeWidth={10}
              strokeLinecap="round"
            />
            <path
              className="tarsi-tail"
              d="M152 500 C 174 560 156 620 168 690 C 173 720 164 742 170 762"
              fill="none"
              stroke={FUR}
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            <ellipse
              className="tarsi-tail"
              cx={170}
              cy={772}
              rx={9}
              ry={14}
              fill={FUR}
              stroke={OUTLINE}
              strokeWidth={3}
            />

            <ellipse
              cx={144}
              cy={522}
              rx={18}
              ry={26}
              transform="rotate(-25 144 522)"
              fill={FUR}
              stroke={OUTLINE}
              strokeWidth={3}
            />
            <ellipse
              cx={130}
              cy={466}
              rx={40}
              ry={52}
              fill={FUR}
              stroke={OUTLINE}
              strokeWidth={3.5}
            />
            <ellipse cx={128} cy={476} rx={24} ry={34} fill={CREAM} />
            <ellipse
              cx={98}
              cy={514}
              rx={22}
              ry={13}
              transform="rotate(-18 98 514)"
              fill={FUR}
              stroke={OUTLINE}
              strokeWidth={3}
            />
            <ellipse
              cx={66}
              cy={536}
              rx={16}
              ry={9}
              fill={FUR}
              stroke={OUTLINE}
              strokeWidth={3}
            />
            {[
              [50, 532],
              [54, 542],
              [64, 546],
            ].map(([cx, cy]) => (
              <circle
                key={`${cx},${cy}`}
                cx={cx}
                cy={cy}
                r={5}
                fill={CREAM}
                stroke={OUTLINE}
                strokeWidth={2}
              />
            ))}

            <g
              ref={headRef}
              className="tarsi-tilt"
              transform="translate(38 296) scale(0.8)"
            >
              <TarsiHead pupilsRef={pupilsRef} />
            </g>

            {[
              {
                d: "M102 446 Q86 438 68 430",
                paws: [
                  [60, 422],
                  [54, 431],
                  [61, 439],
                ],
              },
              {
                d: "M98 482 Q84 478 68 474",
                paws: [
                  [60, 466],
                  [54, 475],
                  [61, 483],
                ],
              },
            ].map(({ d, paws }) => (
              <g key={d}>
                <path
                  d={d}
                  fill="none"
                  stroke={OUTLINE}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={FUR}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                {paws.map(([cx, cy]) => (
                  <circle
                    key={`${cx},${cy}`}
                    cx={cx}
                    cy={cy}
                    r={5}
                    fill={CREAM}
                    stroke={OUTLINE}
                    strokeWidth={2}
                  />
                ))}
              </g>
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}
