"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sketch } from "@/components/Sketch";
import { api, type Paper } from "@/lib/api";

function Card({ p, i }: { p: Paper; i: number }) {
  const [open, setOpen] = useState(false);
  return (
    <Sketch seed={i + 1} className="card">
      <div className="meta">{p.field} · {p.category} · {p.year}</div>
      <h3><Link href={`/paper/${p.id}`}>{p.title}</Link></h3>
      <p className="muted">{p.authors}</p>
      <p className={open ? "" : "clamp"}>{p.abstract}</p>
      <ul className="why" aria-label="Why this paper">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <div className="row end"><button className="link" onClick={() => setOpen(!open)}>{open ? "Less" : "More"}</button><Link href={`/paper/${p.id}`}>Chat with paper ↗</Link></div>
    </Sketch>
  );
}

export default function Dashboard() {
  const [n, setN] = useState("10");
  const [d, setD] = useState<{ field: Paper[]; adjacent: Paper[] }>();
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    api<{ field: Paper[]; adjacent: Paper[] }>(`/recommendations?n=${n}`).then((r) => live && setD(r)).catch((e) => {
      if (e.message.includes("onboarding")) location.href = "/onboarding";
      else if (live) setErr(e.message);
    });
    return () => { live = false; };
  }, [n]);
  return (
    <main className="wide">
      <div className="row between"><h1>Your papers</h1>
        <div className="chips" aria-label="Papers per list">{["5", "10", "20"].map((x) => <button key={x} aria-pressed={x === n} className={`chip ${x === n ? "on" : ""}`} onClick={() => setN(x)}>{x}</button>)}</div>
      </div>
      {err && <p className="err">{err}</p>}
      {!d && !err && <p className="muted">Loading…</p>}
      {d && <>
        <h2>In your field</h2>
        <div className="grid">{d.field.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>
        <h2>Related papers from other fields you may find interesting</h2>
        {d.adjacent.length === 0 && <p className="muted">You chose all fields. Remove one in your profile to see this list.</p>}
        <div className="grid">{d.adjacent.map((p, i) => <Card key={p.id} p={p} i={i + 50} />)}</div>
      </>}
    </main>
  );
}
