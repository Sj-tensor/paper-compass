"use client";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { PdfViewer, type PdfHandle } from "@/components/PdfViewer";
import { Splitter } from "@/components/Splitter";
import { api, stream, type Paper } from "@/lib/api";

type Msg = { role: "user" | "assistant"; content: string; quote?: string; tools?: string[] };

export default function PaperChat() {
  const { id } = useParams<{ id: string }>();
  const pdf = useRef<PdfHandle>(null);
  const end = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<Paper>();
  const [ready, setReady] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [sel, setSel] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    api<Paper>(`/papers/${id}`).then(setPaper).catch((e) => setErr(e.message));
    api(`/papers/${id}/index`, "POST").then(() => setReady(true)).catch((e) => setErr(e.message));
    api<Msg[]>(`/papers/${id}/history`).then((ms) => setMsgs((now) => (now.length ? now : ms))).catch((e) => setErr(e.message));
    return () => run.current?.abort();
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim() || busy || !ready) return;
    const ctl = (run.current = new AbortController());
    const history: Msg[] = [...msgs.filter((m) => m.content), { role: "user", content: q, quote: sel }];
    let all: Msg[] = [...history, { role: "assistant", content: "" }];
    setMsgs(all);
    setQ(""); setSel(""); setBusy(true); setErr("");
    const patch = (f: (m: Msg) => Msg) => { all = [...all.slice(0, -1), f(all[all.length - 1])]; setMsgs(all); };
    try {
      await stream(`/papers/${id}/chat`, { messages: history.slice(-12).map(({ role, content }) => ({ role, content: content.slice(0, 8000) })), selection: sel }, (ev) => {
        if (ctl.signal.aborted) return;
        if (ev.type === "text") patch((m) => ({ ...m, content: m.content + ev.text }));
        else if (ev.type === "tool") {
          pdf.current?.goTo(ev.page, ev.quote ?? ev.section);
          patch((m) => ({ ...m, tools: [...(m.tools ?? []), ev.quote ? `Highlighted text on page ${ev.page}` : `Went to ${ev.section ?? `page ${ev.page}`}`] }));
        } else if (ev.type === "error") setErr(ev.text);
      }, ctl.signal);
    } catch (e: any) { if (!ctl.signal.aborted) setErr(e.message); }
    // Save after each answer, also a stopped one, so the chat is here next time.
    const keep = all.filter((m) => m.content).slice(-200).map((m) => ({ ...m, quote: m.quote || undefined }));
    if (keep.length) api(`/papers/${id}/history`, "PUT", { messages: keep }).catch(() => setErr("Could not save this conversation."));
    if (run.current === ctl) setBusy(false);
  }

  async function clear() {
    try { await api(`/papers/${id}/history`, "DELETE"); setMsgs([]); setErr(""); } catch (e: any) { setErr(e.message); }
  }

  // Stop keeps the part of the answer that already came in.
  function stop() { run.current?.abort(); setBusy(false); }

  return (
    <main className="split">
      <PdfViewer id={id} ref={pdf} onSelect={setSel} />
      <Splitter />
      <section className="chat" aria-label="Chat">
        <div className="row between">
          <h3>{paper?.title ?? "…"}</h3>
          {msgs.length > 0 && !busy && <button className="act" onClick={clear}>Clear chat</button>}
        </div>
        <div className="msgs">
          {!msgs.length && <p className="muted">{ready ? "Ask about this paper. Select text in the PDF to add it here." : err ? "" : "Reading the paper…"}</p>}
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.quote && <blockquote className="clamp">{m.quote}</blockquote>}
              {m.role === "user" ? m.content : m.content ? <Markdown text={m.content} /> : busy && i === msgs.length - 1 ? "…" : ""}
              {m.tools?.map((t, j) => <div className="tag" key={j}>↪ {t}</div>)}
            </div>))}
          {err && <p className="err">{err}</p>}
          <div ref={end} />
        </div>
        <form onSubmit={send}>
          <MotionConfig reducedMotion="user"><AnimatePresence>
            {sel && (
              <motion.div className="selwrap" initial={{ opacity: 0, height: 0, y: 8 }} animate={{ opacity: 1, height: "auto", y: 0 }} exit={{ opacity: 0, height: 0, y: 8 }} transition={{ duration: 0.2 }}>
                <div className="selcard">
                  <div><b>Selected text</b><p className="clamp">{sel}</p></div>
                  <button type="button" aria-label="Remove selected text" onClick={() => setSel("")}>
                    <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M1 1l8 8M9 1L1 9" /></svg>
                  </button>
                </div>
              </motion.div>)}
          </AnimatePresence></MotionConfig>
          <div className="row">
            <textarea rows={1} value={q} aria-label="Message" placeholder="Ask about this paper" onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            {busy ? <button type="button" className="btn" onClick={stop}>Stop</button> : <button className="btn" disabled={!ready}>Send</button>}
          </div>
        </form>
      </section>
    </main>
  );
}
