"use client";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import rough from "roughjs";

const gen = rough.generator();

/** Hand-drawn box around its children (same look as Open Course Map). */
export function Sketch({ children, className = "", seed = 1 }: { children: ReactNode; className?: string; seed?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => set({ w: el.offsetWidth, h: el.offsetHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const paths = useMemo(() => (s.w ? gen.toPaths(gen.rectangle(3, 3, s.w - 6, s.h - 6, { seed, roughness: 1.6, strokeWidth: 1.5 })) : []), [s, seed]);
  return (
    <div ref={ref} className={`sketch ${className}`}>
      <svg aria-hidden width={s.w} height={s.h}>{paths.map((p, i) => <path key={i} d={p.d} fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeLinecap="round" />)}</svg>
      {children}
    </div>
  );
}
