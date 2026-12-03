"use client";
import Link from "next/link";
import { useState } from "react";
import { Markdown } from "@/components/Markdown";
import { Sketch } from "@/components/Sketch";
import { stream } from "@/lib/api";

type Source = { id: string | null; title: string; year: number; live: boolean; url?: string };

export default function Ask() {
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const [src, setSrc] = useState<Source[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setText(""); setSrc([]); setErr(""); setBusy(true);
    try {
      await stream("/ask", { question: q }, (ev) => {
        if (ev.type === "sources") setSrc(ev.sources);
        else if (ev.type === "text") setText((t) => t + ev.text);
        else if (ev.type === "error") setErr(ev.text);
      });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  // drop citation numbers that do not exist
  const safe = text.replace(/\[(\d+)\]/g, (m, n) => (+n >= 1 && +n <= src.length ? m : ""));
  return (
    <main className="mid">
      <h1>Ask a research question</h1>
      <form className="row" onSubmit={go}><input value={q} minLength={3} required aria-label="Question" placeholder="What is still open in retrieval-augmented generation?" onChange={(e) => setQ(e.target.value)} /><button className="btn" disabled={busy}>{busy ? "Thinking…" : "Ask"}</button></form>
      {err && <p className="err">{err}</p>}
      {text && <Sketch seed={7}><Markdown text={safe} /></Sketch>}
      {src.length > 0 && <><h2>Papers used</h2><ol className="sources">{src.map((s, i) => <li key={i}>
        {s.id ? <Link href={`/paper/${s.id}`}>{s.title}</Link> : s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title} <span className="muted">({s.year})</span>{s.live && <span className="tag">live from OpenAlex</span>}
      </li>)}</ol></>}
    </main>
  );
}
