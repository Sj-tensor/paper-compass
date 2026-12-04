"use client";
import { AnimatePresence, MotionConfig, motion, type Variants } from "motion/react";
import { useEffect, useState } from "react";
import { api, FIELDS, type Profile } from "@/lib/api";

type Author = { id: string; name: string; works: number; university: string; topics: string[] };

const spring = { type: "spring", stiffness: 420, damping: 30 } as const;
const page: Variants = { show: { transition: { staggerChildren: 0.09 } } };
const rise: Variants = { hide: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 200, damping: 26 } } };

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
    try { await api("/profile", "PUT", { ...p, interests }); location.href = "/dashboard"; }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
    <motion.main className="settings" variants={page} initial="hide" animate="show">
      <motion.div variants={rise}><h1>Profile</h1><p className="muted">We use this to choose papers for you.</p></motion.div>

      <motion.section variants={rise}>
        <div><h2>About you</h2><p className="muted">Your university does not change your recommendations.</p></div>
        <div className="fields">
          <label>Name<input value={p.name} autoComplete="name" onChange={(e) => set({ name: e.target.value })} /></label>
          <label>University<input value={p.university} autoComplete="organization" onChange={(e) => set({ university: e.target.value })} /></label>
        </div>
      </motion.section>

      <motion.section variants={rise}>
        <div><h2>Research</h2><p className="muted">Papers outside your fields go in the related list.</p></div>
        <div className="fields">
          <div className="lab">Fields
            <div className="chips">{FIELDS.map((f) => {
              const on = p.fields.includes(f);
              return <motion.button key={f} whileHover={{ y: -2 }} whileTap={{ scale: 0.93 }} aria-pressed={on} className={`chip ${on ? "on" : ""}`} onClick={() => set({ fields: on ? p.fields.filter((x) => x !== f) : [...p.fields, f] })}>{f}</motion.button>;
            })}</div>
          </div>
          <label>Interests
            <span className="row"><input value={interest} placeholder="e.g. graph neural networks" onChange={(e) => setInterest(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} /><button className="ghost" type="button" disabled={!interest.trim()} onClick={add}>Add</button></span>
          </label>
          <div className="chips"><AnimatePresence mode="popLayout" initial={false}>{p.interests.map((i) => (
            <motion.span key={i} layout initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} className="pill">
              {i}<button aria-label={`Remove ${i}`} onClick={() => set({ interests: p.interests.filter((x) => x !== i) })}>×</button>
            </motion.span>))}</AnimatePresence></div>
        </div>
      </motion.section>

      <motion.section variants={rise}>
        <div><h2>Your papers</h2><p className="muted">Optional. We find your papers in OpenAlex and use them as a signal.</p></div>
        <div className="fields">
          <label>Google Scholar link<input type="url" value={p.scholar_url} placeholder="https://scholar.google.com/citations?user=…" onChange={(e) => set({ scholar_url: e.target.value })} /></label>
          <button className="ghost" disabled={!p.name} onClick={find}>Find my papers</button>
          {p.openalex_id && !found && <p className="muted">Linked to OpenAlex author {p.openalex_id}. <button className="link" onClick={() => set({ openalex_id: null })}>Unlink</button></p>}
          {found?.length === 0 && <p className="muted">No match. You can skip this.</p>}
          {found && found.length > 0 && <motion.div className="authors" initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }}>{found.map((a) => {
            const on = p.openalex_id === a.id;
            return (
              <motion.button key={a.id} variants={rise} aria-pressed={on} className={`author ${on ? "on" : ""}`} onClick={() => set({ openalex_id: on ? null : a.id })}>
                <span><b>{a.name}</b><span className="muted">{[a.university || "No university listed", `${a.works} papers`, ...a.topics].join(" · ")}</span></span>
                <span className="pick">{on ? "✓ Selected" : "This is me"}</span>
              </motion.button>);
          })}</motion.div>}
        </div>
      </motion.section>

      <div className="savebar">
        <AnimatePresence>{err && <motion.p key={err} className="err" role="alert" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>{err}</motion.p>}</AnimatePresence>
        <motion.button className="solid" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</motion.button>
      </div>
    </motion.main>
    </MotionConfig>
  );
}
