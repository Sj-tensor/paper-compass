"use client";
import type { PointerEvent } from "react";

/** Drag bar between the two columns of a `.split` grid. Arrow keys move it too. */
export function Splitter() {
  function set(bar: HTMLElement, pct: number) {
    const left = Math.min(75, Math.max(25, pct)), s = bar.parentElement!.style;
    s.setProperty("--l", `${left}fr`); s.setProperty("--r", `${100 - left}fr`);
    bar.setAttribute("aria-valuenow", String(Math.round(left)));
  }
  function at(bar: HTMLElement, x: number) {
    const r = bar.parentElement!.getBoundingClientRect();
    return ((x - r.left) / r.width) * 100;
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) set(e.currentTarget, at(e.currentTarget, e.clientX));
  }
  return (
    <div className="splitter" role="separator" aria-orientation="vertical" aria-label="Resize the two sides" aria-valuemin={25} aria-valuemax={75} tabIndex={0}
      onMouseDown={(e) => e.preventDefault()} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag}
      onKeyDown={(e) => {
        const step = e.key === "ArrowLeft" ? -2 : e.key === "ArrowRight" ? 2 : 0, r = e.currentTarget.getBoundingClientRect();
        if (step) { e.preventDefault(); set(e.currentTarget, at(e.currentTarget, r.left + r.width / 2) + step); }
      }} />
  );
}
