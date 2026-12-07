"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { formatRoomCode, roomCodeFor, roomCodeWindow, ROOM_CODE_WINDOW_MS } from "@/lib/room-code";
import Button from "@/app/_components/button";

// The rotating room code for a session that requires one: the 6-digit
// number plus a QR of /student?room=..., so a student can either type it or
// point their phone camera at the screen. "Show on projector" makes it full
// screen, big enough to read from the back of the room.
export default function RoomCodeDisplay({ token }: { token: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  // The QR only renders once a code exists (after mount), so this never
  // differs between server and client output.
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const boxRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let lastWindow = -1;
    async function tick() {
      const now = Date.now();
      const w = roomCodeWindow(now);
      setSecondsLeft(Math.ceil(((w + 1) * ROOM_CODE_WINDOW_MS - now) / 1000));
      if (w !== lastWindow) {
        lastWindow = w;
        const next = await roomCodeFor(token, w);
        if (!cancelled) setCode(next);
      }
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [token]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else boxRef.current?.requestFullscreen?.();
  }

  const link = code ? `${origin}/student?room=${code}` : "";

  return (
    <div
      ref={boxRef}
      className={`flex flex-col items-center rounded-[14px] bg-card text-ink ${
        fullscreen ? "justify-center gap-8 p-10" : "mt-6 w-full max-w-sm gap-3 p-5"
      }`}
    >
      <p className={`font-medium text-muted ${fullscreen ? "text-3xl" : "text-sm"}`}>Room code</p>
      {code ? (
        <>
          <p
            className={`font-mono font-semibold tracking-widest text-navy ${fullscreen ? "text-[12rem] leading-none" : "text-5xl"}`}
          >
            {formatRoomCode(code)}
          </p>
          <QRCodeSVG value={link} size={fullscreen ? 320 : 150} marginSize={2} level="M" />
        </>
      ) : (
        <p className="h-12 text-sm text-muted">Generating...</p>
      )}
      <div className={`h-1.5 overflow-hidden rounded-full bg-rule ${fullscreen ? "w-96" : "w-40"}`}>
        <div
          className="h-full rounded-full bg-gold transition-[width] duration-1000 ease-linear"
          style={{ width: `${(secondsLeft / 30) * 100}%` }}
        />
      </div>
      <p className={`text-center text-muted ${fullscreen ? "text-2xl" : "text-xs"}`}>
        Changes in {secondsLeft}s. Students open GAINS on their phone and enter this code, or scan the QR.
      </p>
      <Button size="sm" variant="secondary" onClick={toggleFullscreen}>
        {fullscreen ? "Exit full screen" : "Show on projector"}
      </Button>
    </div>
  );
}
