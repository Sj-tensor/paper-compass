"use client";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { PaperMap, type MapLink } from "@/components/PaperMap";
import { PdfViewer } from "@/components/PdfViewer";
import { Splitter } from "@/components/Splitter";
import { api, stream, type Profile } from "@/lib/api";

type Source = { id: string | null; title: string; abstract: string; authors: string; year: number; match?: number; field?: string; cited_by?: number; live: boolean; url?: string };
type Msg = { role: "user" | "assistant"; content: string; sources?: Source[]; links?: MapLink[]; asked?: string };
type Chat = { id: string; title: string; updated_at: string };

const noop = () => {};
const spring = { type: "spring", stiffness: 320, damping: 32 } as const;
const up = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } };
const PATHS = {
  send: "M12 19V5M5 12l7-7 7 7", back: "M19 12H5M12 19l-7-7 7-7", down: "M12 5v14M5 12l7 7 7-7", check: "M5 13l4 4L19 7", history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3.5 2", trash: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13", close: "M6 6l12 12M18 6L6 18",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z", copy: "M9 9h11v11H9zM5 15H4V4h11v1", papers: "M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
};
const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
);

function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <button className="act" onClick={async () => { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1500); }}><Icon name={ok ? "check" : "copy"} />{ok ? "Copied" : "Copy"}</button>;
}

/** Ring that fills to the match percent. Green is strong, blue is fair, amber is weak. */
function Match({ pct }: { pct?: number }) {
  if (!pct) return <span className="match live">Live</span>;
  const level = pct >= 85 ? "strong" : pct >= 78 ? "fair" : "weak";
  return (
    <span className={`match ${level}`}>
      <svg viewBox="0 0 56 56" aria-hidden><circle cx="28" cy="28" r="24" /><motion.circle className="fill" cx="28" cy="28" r="24" variants={{ initial: { pathLength: 0 }, animate: { pathLength: pct / 100, transition: { duration: 0.8, ease: "easeOut" } } }} /></svg>
      <b>{pct}%</b><small>match</small>
    </span>
  );
}

const keyOf = (s: Source) => s.id ?? s.url ?? s.title;

function Papers({ sources, links, asked, open, setOpen }: { sources: Source[]; links: MapLink[]; asked: string; open: Source | null; setOpen: (s: Source | null) => void }) {
  const [map, setMap] = useState(false);
  const dots = useMemo(() => sources.map((s) => ({ ...s, key: keyOf(s), note: s.match ? `${s.match}% match with your question` : "Live from OpenAlex" })), [sources]);
  const view = open ? (
    <motion.section key="reader" className="papers" aria-label="Paper" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 28, transition: { duration: 0.12 } }}>
      <div className="head">
        <button className="act" onClick={() => setOpen(null)}><Icon name="back" />Papers</button>
        <h3 title={open.title}>{open.title}</h3>
        {open.id && <Link className="act" href={`/paper/${open.id}`}>Chat with paper</Link>}
      </div>
      <div className="reader">
        {open.id ? <PdfViewer key={open.id} id={open.id} onSelect={noop} ref={null} /> : (
          <div className="abstract">
            <p className="muted">{open.authors} · {open.year}</p>
            <p>{open.abstract}</p>
            <p className="muted">This paper has no arXiv PDF.</p>
            {open.url && <a href={open.url} target="_blank" rel="noreferrer">Open at the publisher ↗</a>}
          </div>)}
      </div>
    </motion.section>
  ) : (
    <motion.section key="list" className="papers" aria-label="Similar papers" initial={{ opacity: 0, x: -28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -28, transition: { duration: 0.12 } }}>
      <div className="head"><h3>Papers</h3>{sources.length > 0 && <>
        <span className="muted">{sources.length} found</span>
        <div className="tabs">{["List", "Map"].map((t) => (
          <button key={t} aria-pressed={map === (t === "Map")} onClick={() => setMap(t === "Map")}>{map === (t === "Map") && <motion.i layoutId="askview" />}<span>{t}</span></button>))}</div>
      </>}</div>
      {sources.length === 0
        ? <div className="empty"><p className="muted">Papers that match your question show here.</p></div>
        : map ? <PaperMap papers={dots} links={links} hub={asked} numbered onRead={(k) => setOpen(sources.find((s) => keyOf(s) === k)!)} />
        : <motion.div key={sources.map((s) => s.id ?? s.url).join()} className="plist" initial="initial" animate="animate" variants={{ animate: { transition: { staggerChildren: 0.045 } } }}>{sources.map((s, i) => (
          <motion.button key={s.id ?? s.url ?? i} variants={up} whileTap={{ scale: 0.985 }} className="pitem" onClick={() => setOpen(s)}>
            <span className="num">{i + 1}</span>
            <span>
              <b>{s.title}</b>
              <span className="muted">{s.authors.split(", ").slice(0, 3).join(", ")}{s.authors.split(", ").length > 3 && " et al."} · {s.year}{s.live && " · Live from OpenAlex"}</span>
              <span className="clamp">{s.abstract}</span>
            </span>
            <Match pct={s.match} />
          </motion.button>))}</motion.div>}
    </motion.section>
  );
  return <AnimatePresence mode="wait" initial={false}>{view}</AnimatePresence>;
}

/** The conversation as Markdown. Each answer keeps its own numbered references, like in the app. */
function toMarkdown(msgs: Msg[]) {
  const first = msgs.find((m) => m.role === "user")?.content.replace(/\s+/g, " ") ?? "Conversation";
  const out = [`# ${first}`, "", `*Exported from Paper Compass on ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. Answers use paper abstracts and can be wrong.*`, ""];
  for (const m of msgs.filter((m) => m.content)) {
    if (m.role === "user") { out.push(`## ${m.content.replace(/\s+/g, " ")}`, ""); continue; }
    out.push(m.content.trim().replace(/^(#{1,5}) /gm, "$1# "), ""); // answer headings go one level under the question
    if (m.sources?.length) out.push("**Papers**", "", ...m.sources.map((s, i) => `- [${i + 1}] ${s.title}. ${s.authors} (${s.year}). ${s.id ? `https://arxiv.org/abs/${s.id}` : s.url ?? ""}`.trimEnd()), "");
  }
  return out.join("\n");
}

function download(msgs: Msg[]) {
  const name = (msgs.find((m) => m.role === "user")?.content ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toMarkdown(msgs)], { type: "text/markdown" }));
  a.download = `${name || "conversation"}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function when(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? `Today, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function History({ current, onOpen, onDelete, onClose }: { current: string | null; onOpen: (id: string) => void; onDelete: (id: string) => Promise<void>; onClose: () => void }) {
  const [list, setList] = useState<Chat[]>();
  const [sure, setSure] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    api<Chat[]>("/chats").then(setList).catch((e) => setErr(e.message));
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);
  async function remove(id: string) {
    if (sure !== id) return setSure(id);
    try { await onDelete(id); setList((l) => l!.filter((c) => c.id !== id)); } catch (e: any) { setErr(e.message); }
  }
  return (
    <>
      <motion.div className="shade" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
      <motion.aside className="past" role="dialog" aria-label="Previous conversations" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }}>
        <div className="head"><h3>Conversations</h3><button className="act" aria-label="Close" autoFocus onClick={onClose}><Icon name="close" /></button></div>
        {err && <p className="err">{err}</p>}
        {list?.length === 0 && <p className="muted">No conversations yet.</p>}
        <ul>
          <AnimatePresence initial={false}>
            {list?.map((c) => (
              <motion.li key={c.id} className={c.id === current ? "on" : ""} exit={{ opacity: 0, height: 0 }}>
                <button className="go" onClick={() => onOpen(c.id)}><b>{c.title}</b><span className="muted">{when(c.updated_at)}</span></button>
                <button className={`act ${sure === c.id ? "sure" : ""}`} aria-label={`Delete: ${c.title}`} onClick={() => remove(c.id)} onBlur={() => setSure("")}>{sure === c.id ? "Delete?" : <Icon name="trash" />}</button>
              </motion.li>))}
          </AnimatePresence>
        </ul>
      </motion.aside>
    </>
  );
}

export default function Ask() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [links, setLinks] = useState<MapLink[]>([]);
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState<Source | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [away, setAway] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // follow new text only if the user is at the bottom
  const run = useRef<AbortController | null>(null);
  const [past, setPast] = useState(false);
  const [chat, setChat] = useState<string | null>(null);
  const gone = useRef(new Set<string>()); // deleted chats, so a late save does not bring one back

  useEffect(() => {
    api<Profile | null>("/profile").then((p) => p && setInterests(p.interests.slice(0, 3))).catch((e) => setErr(e.message));
    return () => run.current?.abort();
  }, []);
  useEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs]);

  /** Show the papers of one answer on the left. */
  function show(m?: Msg, paper: Source | null = null) { setSources(m?.sources ?? []); setLinks(m?.links ?? []); setAsked(m?.asked ?? ""); setOpen(paper); }

  async function send(text: string) {
    text = text.trim();
    if (text.length < 3 || busy) return;
    const ctl = (run.current = new AbortController());
    const id = chat ?? crypto.randomUUID();
    setChat(id);
    const history: Msg[] = [...msgs.filter((m) => m.content), { role: "user", content: text }];
    let all: Msg[] = [...history, { role: "assistant", content: "" }];
    setMsgs(all);
    const save = () => { if (!gone.current.has(id)) api(`/chats/${id}`, "PUT", { messages: all.filter((m) => m.content).slice(-200) }).catch(() => setErr("Could not save this conversation.")); };
    save();
    setQ(""); setErr(""); setBusy(true); setAway(false); stick.current = true;
    const patch = (f: (m: Msg) => Msg) => { all = [...all.slice(0, -1), f(all[all.length - 1])]; setMsgs(all); };
    try {
      await stream("/ask", { messages: history.slice(-13).map(({ role, content }) => ({ role, content: content.slice(0, 8000) })) }, (ev) => {
        if (ctl.signal.aborted) return;
        if (ev.type === "sources") { patch((m) => ({ ...m, sources: ev.sources, links: ev.links, asked: text })); show(all[all.length - 1]); }
        else if (ev.type === "text") patch((m) => ({ ...m, content: m.content + ev.text }));
        else if (ev.type === "error") setErr(ev.text);
      }, ctl.signal);
    } catch (e: any) { if (!ctl.signal.aborted) setErr(e.message); }
    save();
    if (run.current === ctl) setBusy(false);
  }

  function stop() { run.current?.abort(); setBusy(false); }
  function reset() { stop(); run.current = null; setChat(null); setMsgs([]); show(); setErr(""); }
  async function load(id: string) {
    setPast(false);
    if (id === chat) return;
    reset();
    try {
      const ms = await api<Msg[]>(`/chats/${id}`);
      stick.current = true; setChat(id); setMsgs(ms); show(ms.findLast((m) => m.sources));
    } catch (e: any) { setErr(e.message); }
  }
  async function remove(id: string) {
    gone.current.add(id);
    try { await api(`/chats/${id}`, "DELETE"); } catch (e) { gone.current.delete(id); throw e; }
    if (id === chat) reset();
  }

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
    <main className="split half">
      <Papers sources={sources} links={links} asked={asked} open={open} setOpen={setOpen} />
      <Splitter />
      <section className={`ask ${msgs.length ? "" : "fresh"}`} aria-label="Conversation">
        <div className="askbar">
          <button className="act" onClick={() => setPast(true)}><Icon name="history" />History</button>
          {msgs.length > 0 && <div>
            {!busy && <button className="act" onClick={() => download(msgs)}><Icon name="download" />Export</button>}
            <button className="act" onClick={reset}><Icon name="edit" />New chat</button>
          </div>}
        </div>
        <AnimatePresence>{past && <History current={chat} onOpen={load} onDelete={remove} onClose={() => setPast(false)} />}</AnimatePresence>
        <div className="msgs" ref={box} onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60; setAway(!stick.current); }}>
          <div className="col">
            {!msgs.length && <motion.h2 className="hello" {...up}>What do you want to research?</motion.h2>}
            {msgs.map((m, i) => {
              const live = busy && i === msgs.length - 1;
              if (m.role === "user") return <motion.div key={i} className="msg user" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}>{m.content}</motion.div>;
              return (
                <div key={i} className="msg assistant">
                  {m.content ? <Markdown text={m.content} cites={m.sources?.length} onCite={(n) => show(m, m.sources![n - 1])} />
                    : live && <span className="thinking">
                      <span className="dots" aria-hidden>{[0, 1, 2].map((d) => <motion.i key={d} animate={{ y: [0, -5, 0], opacity: [0.35, 1, 0.35] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15, ease: "easeInOut" }} />)}</span>
                      <AnimatePresence mode="wait" initial={false}><motion.span key={m.sources ? "r" : "s"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>{m.sources ? "Reading the papers" : "Searching papers"}</motion.span></AnimatePresence>
                    </span>}
                  {m.content && !live && <motion.div className="acts" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <Copy text={m.content} />
                    {!!m.sources?.length && <button className={`act ${m.sources === sources ? "on" : ""}`} onClick={() => show(m)}><Icon name="papers" />{m.sources.length} papers</button>}
                  </motion.div>}
                </div>);
            })}
            {err && <p className="err" role="alert">{err}</p>}
          </div>
        </div>
        <motion.div className="dock col" layout="position" layoutDependency={msgs.length > 0}>
          <AnimatePresence>{away && <motion.button key="jump" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} className="jump" aria-label="Go to the latest message" onClick={() => { box.current!.scrollTop = box.current!.scrollHeight; }}><Icon name="down" /></motion.button>}</AnimatePresence>
          <form className="composer" onSubmit={(e) => { e.preventDefault(); send(q); }}>
            <textarea rows={1} value={q} maxLength={1000} aria-label="Question" placeholder={msgs.length ? "Ask a follow-up" : "Ask about a topic or a research question"} onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(q); } }} />
            {busy ? <motion.button key="stop" type="button" className="round" aria-label="Stop" initial={{ scale: 0.6 }} animate={{ scale: 1 }} whileTap={{ scale: 0.88 }} onClick={stop}><span className="stop" /></motion.button>
              : <motion.button key="send" className="round" aria-label="Send" initial={{ scale: 0.6 }} animate={{ scale: 1 }} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.88 }} disabled={q.trim().length < 3}><Icon name="send" /></motion.button>}
          </form>
          {!msgs.length
            ? <div className="starters">{interests.map((i) => `What is still open in ${i}?`).map((t, i) => <motion.button key={t} {...up} transition={{ ...spring, delay: 0.1 + i * 0.07 }} whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} onClick={() => send(t)}>{t}</motion.button>)}</div>
            : <p className="fine">Answers use paper abstracts and can be wrong. Check the cited papers.</p>}
        </motion.div>
      </section>
    </main>
    </MotionConfig>
  );
}
