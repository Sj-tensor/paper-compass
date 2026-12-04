"use client";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { api, FIELDS, type Paper } from "@/lib/api";

const PAGE = 30; // same as the API

export default function Discover() {
  const [tab, setTab] = useState<"all" | "saved">("all");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [field, setField] = useState("");
  const [papers, setPapers] = useState<Paper[]>([]);
  const [saved, setSaved] = useState<Paper[]>();
  const [more, setMore] = useState(true);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const key = `${q}|${field}`;

  useEffect(() => { api<Paper[]>("/saved").then(setSaved).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  useEffect(() => { setPapers([]); setMore(true); setErr(""); }, [key]);

  // Load the next page each time the end of the list comes near.
  useEffect(() => {
    if (tab !== "all" || !more) return;
    let live = true, busy = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || busy) return;
      busy = true;
      try {
        const next = await api<Paper[]>(`/discover?${new URLSearchParams({ q, offset: String(papers.length), ...(field && { field }) })}`);
        if (!live) return;
        setPapers([...papers, ...next]); setMore(next.length === PAGE);
      } catch (e: any) { if (live) { setErr(e.message); setMore(false); } }
    }, { rootMargin: "900px" });
    io.observe(end.current!);
    return () => { live = false; io.disconnect(); };
  }, [tab, key, papers, more]);

  async function toggle(p: Paper) {
    const had = saved!.some((s) => s.id === p.id);
    const flip = (add: boolean) => setSaved((l) => (add ? [p, ...l!] : l!.filter((s) => s.id !== p.id)));
    flip(!had); setErr("");
    try { await api(`/saved/${p.id}`, had ? "DELETE" : "PUT"); } catch (e: any) { flip(had); setErr(e.message); }
  }

  const list = tab === "all" ? papers : saved ?? [];
  return (
    <MotionConfig reducedMotion="user">
      <main className="disc">
        <header>
          <h1>Discover</h1>
          <div className="tabs">
            {(["all", "saved"] as const).map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {tab === t && <motion.i layoutId="tab" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span>{t === "all" ? "All papers" : `Saved${saved ? ` (${saved.length})` : ""}`}</span>
              </button>))}
          </div>
        </header>
        {tab === "all" && <div className="filters">
          <input type="search" aria-label="Search papers" placeholder="Search by topic, title or idea" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="chips">{["", ...FIELDS].map((f) => <button key={f} aria-pressed={f === field} className={`chip ${f === field ? "on" : ""}`} onClick={() => setField(f)}>{f || "All fields"}</button>)}</div>
        </div>}
        {err && <p className="err">{err}</p>}
        <div className="dgrid" key={tab + key}>
          <AnimatePresence>
            {list.map((p, i) => {
              const on = !!saved?.some((s) => s.id === p.id);
              return (
                <motion.article key={p.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0, transition: { delay: (i % PAGE) * 0.015 } }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}>
                  <Link href={`/paper/${p.id}`}>{p.title}</Link>
                  <span className="muted">{p.authors.split(", ").slice(0, 3).join(", ")}{p.authors.split(", ").length > 3 && " et al."}</span>
                  <p className="clamp">{p.abstract}</p>
                  <div className="foot">
                    <span className="muted">{p.field}, {p.year}<br />Cited by {p.cited_by.toLocaleString("en-US")}</span>
                    <motion.button whileTap={{ scale: 0.9 }} className={on ? "save on" : "save"} aria-pressed={on} aria-label={`${on ? "Saved" : "Save"}: ${p.title}`} disabled={!saved} onClick={() => toggle(p)}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden><path d="M3.5 2h9v12L8 10.6 3.5 14z" /></svg>
                      {on ? "Saved" : "Save"}
                    </motion.button>
                  </div>
                </motion.article>);
            })}
          </AnimatePresence>
        </div>
        {tab === "saved" && saved?.length === 0 && <p className="none muted">No saved papers yet. Press Save on a paper and it shows here.</p>}
        {tab === "all" && <div ref={end} className="none muted">{more ? "Loading…" : ""}</div>}
      </main>
    </MotionConfig>
  );
}
