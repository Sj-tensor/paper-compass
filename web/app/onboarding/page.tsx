"use client";
import { useEffect, useState } from "react";
import { Sketch } from "@/components/Sketch";
import { api, FIELDS, type Profile } from "@/lib/api";

type Author = { id: string; name: string; works: number; university: string; topics: string[] };

export default function Onboarding() {
  const [p, setP] = useState<Profile>({ name: "", university: "", scholar_url: "", openalex_id: null, interests: [], fields: [] });
  const [interest, setInterest] = useState("");
  const [found, setFound] = useState<Author[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (v: Partial<Profile>) => setP((o) => ({ ...o, ...v }));

  useEffect(() => { api<Profile | null>("/profile").then((r) => r && setP(r)).catch((e) => setErr(e.message)); }, []);

  const withInterest = () => {
    const t = interest.trim();
    return t && !p.interests.includes(t) ? [...p.interests, t].slice(0, 10) : p.interests;
  };
  const add = () => { set({ interests: withInterest() }); setInterest(""); };

  async function find() {
    setErr("");
    try { setFound(await api(`/authors?name=${encodeURIComponent(p.name)}&university=${encodeURIComponent(p.university)}`)); }
    catch (e: any) { setErr(e.message); }
  }
  async function save() {
    const interests = withInterest();
    if (!p.name || !interests.length || !p.fields.length) return setErr("Add your name, one field and one interest.");
    setBusy(true);
    try { await api("/profile", "PUT", { ...p, interests }); location.href = "/"; }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <main className="narrow">
      <h1>About you</h1>
      <Sketch seed={4}>
        <label>Name<input value={p.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label>University<input value={p.university} onChange={(e) => set({ university: e.target.value })} /></label>
        <div className="lab">Your fields
          <div className="chips">{FIELDS.map((f) => {
            const on = p.fields.includes(f);
            return <button key={f} aria-pressed={on} className={`chip ${on ? "on" : ""}`} onClick={() => set({ fields: on ? p.fields.filter((x) => x !== f) : [...p.fields, f] })}>{f}</button>;
          })}</div>
        </div>
        <label>Research interests
          <span className="row"><input value={interest} placeholder="e.g. graph neural networks" onChange={(e) => setInterest(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} /><button className="btn alt" type="button" onClick={add}>Add</button></span>
        </label>
        <div className="chips">{p.interests.map((i) => <button key={i} className="chip on" aria-label={`Remove ${i}`} onClick={() => set({ interests: p.interests.filter((x) => x !== i) })}>{i} ✕</button>)}</div>
        <label>Google Scholar link (optional)<input value={p.scholar_url} onChange={(e) => set({ scholar_url: e.target.value })} /></label>
        <div className="lab">Your own papers (optional)
          <p className="muted">We look for your name in OpenAlex and use your papers as a signal.</p>
          <button className="btn alt" disabled={!p.name} onClick={find}>Find my papers</button>
          {found?.length === 0 && <p>No match. You can skip this.</p>}
          {found?.map((a) => (
            <button key={a.id} className={`author ${p.openalex_id === a.id ? "on" : ""}`} onClick={() => set({ openalex_id: p.openalex_id === a.id ? null : a.id })}>
              <b>{a.name}</b> · {a.works} papers<br /><span className="muted">{a.university || "No university listed"} · {a.topics.join(", ")}</span>
              <span className="pick">{p.openalex_id === a.id ? "✓ This is me" : "This is me"}</span>
            </button>))}
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      </Sketch>
    </main>
  );
}
