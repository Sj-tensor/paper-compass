"use client";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { FIELDS, useSignedIn } from "@/lib/api";

// One real paper from our collection for each field, in the order of FIELDS.
const PAPERS = [
  ["Attention Is All You Need", "Vaswani et al."],
  ["Observation of Gravitational Waves from a Binary Black Hole Merger", "LIGO and Virgo Collaborations"],
  ["Convex Optimization: Algorithms and Complexity", "Bubeck"],
  ["Distilling the Knowledge in a Neural Network", "Hinton, Vinyals and Dean"],
  ["Robust Speech Recognition via Large-Scale Weak Supervision", "Radford et al."],
];
const STEP = 360 / FIELDS.length;
const TICKS = Array.from({ length: 60 }, (_, i) => i * 6);
const spot = (i: number) => {
  const a = (i * STEP * Math.PI) / 180;
  return { left: `${(50 + 43 * Math.sin(a)).toFixed(2)}%`, top: `${(50 - 41 * Math.cos(a)).toFixed(2)}%` };
};

function Compass() {
  const [turn, setTurn] = useState(0); // steps, can pass a full circle so the needle takes the short way
  const [hold, setHold] = useState(false);
  const calm = useReducedMotion();
  const n = FIELDS.length, on = ((turn % n) + n) % n;
  useEffect(() => {
    if (hold || calm) return;
    const t = setInterval(() => setTurn((x) => x + 1), 3200);
    return () => clearInterval(t);
  }, [hold, calm]);
  const point = (i: number) => setTurn((x) => {
    let d = (((i - x) % n) + n) % n;
    if (d > n / 2) d -= n;
    return x + d;
  });
  return (
    <div className="compass" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="dial">
        <svg viewBox="0 0 200 200" aria-hidden>
          <circle className="rim" cx="100" cy="100" r="97" />
          {TICKS.map((a) => <line key={a} className={a % 72 ? "" : "big"} x1="100" x2="100" y1="8" y2={a % 72 ? 13 : 19} transform={`rotate(${a} 100 100)`} />)}
          <motion.g initial={{ rotate: -50 }} animate={{ rotate: turn * STEP }} transition={{ type: "spring", stiffness: 55, damping: 7 }} style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}>
            <path className="north" d="M100 28 L112 100 L88 100 Z" /><path className="south" d="M100 172 L112 100 L88 100 Z" />
          </motion.g>
          <circle className="hub" cx="100" cy="100" r="5" />
        </svg>
        {FIELDS.map((f, i) => <button key={f} style={spot(i)} aria-pressed={i === on} onMouseEnter={() => point(i)} onFocus={() => point(i)} onClick={() => point(i)}>{f}</button>)}
      </div>
      <div className="found">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={on} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}><b>{PAPERS[on][0]}</b>{PAPERS[on][1]}</motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

const PARTS = [
  ["Find", "Get papers for your field, and from fields next to it. Each one tells you why it is there.",
    <><rect x="14" y="14" width="152" height="22" rx="6" className="lit" /><rect x="14" y="49" width="152" height="22" rx="6" /><rect x="14" y="84" width="152" height="22" rx="6" /><path d="M26 25h88M26 60h104M26 95h72" /></>],
  ["Ask", "Type a research question. See what is done, what is still open, and the papers behind each answer.",
    <><rect x="70" y="14" width="96" height="24" rx="12" className="lit" /><path d="M14 58h136M14 74h118M14 90h128M14 106h60" /><circle cx="90" cy="106" r="5" className="dot" /></>],
  ["Chat", "Open a PDF and talk to it. The assistant takes you to the page and marks the line.",
    <><rect x="14" y="10" width="84" height="100" rx="6" /><path d="M26 28h60M26 42h60M26 84h60M26 98h38" /><rect x="22" y="54" width="68" height="17" rx="3" className="lit" /><path d="M26 62.5h56" /><rect x="110" y="30" width="56" height="20" rx="10" className="lit" /><path d="M112 66h50M112 80h38" /></>],
] as const;

export default function Landing() {
  const start = useSignedIn() ? <Link className="solid" href="/dashboard">Open your papers</Link> : <Link className="solid" href="/login#new">Get started</Link>;
  return (
    <MotionConfig reducedMotion="user">
      <main className="landing">
        <section className="hero">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h1>Know which paper to read next</h1>
            <p>Paper Compass learns what you work on and points you to the research that matters.</p>
            {start}
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }}><Compass /></motion.div>
        </section>
        <section className="parts">
          {PARTS.map(([name, text, art]) => (
            <div key={name}>
              <svg viewBox="13 0 160 120" aria-hidden>{art}</svg>
              <h2>{name}</h2><p>{text}</p>
            </div>))}
        </section>
        <footer><p>19,905 arXiv papers and the 305,627 citations between them.</p>{start}</footer>
      </main>
    </MotionConfig>
  );
}
