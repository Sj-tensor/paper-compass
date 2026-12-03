"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { API, token } from "@/lib/api";

export type PdfHandle = { goTo: (page: number, find?: string) => void };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Range that covers `text` inside a text layer. Ignores case, spaces, hyphens and punctuation. */
function findRange(layer: HTMLElement, text: string) {
  const at: [Text, number][] = [];
  let all = "";
  const walk = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
    for (let i = 0; i < n.data.length; i++) for (const ch of norm(n.data[i])) { all += ch; at.push([n, i]); }
  const q = norm(text), i = all.indexOf(q);
  if (!q || i < 0) return null;
  const r = document.createRange();
  r.setStart(...at[i]);
  const [n, o] = at[i + q.length - 1];
  r.setEnd(n, o + 1);
  return r;
}

export function PdfViewer({ id, onSelect, ref }: { id: string; onSelect: (t: string) => void; ref: Ref<PdfHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [scale, setScale] = useState(1);
  const [err, setErr] = useState("");
  const done = useRef(new Map<number, Promise<void>>());

  useEffect(() => {
    let dead = false, d: PDFDocumentProxy | undefined;
    (async () => {
      const lib = await import("pdfjs-dist");
      lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      d = await lib.getDocument({ url: `${API}/papers/${id}/pdf`, httpHeaders: { authorization: `Bearer ${await token()}` } }).promise;
      const v = (await d.getPage(1)).getViewport({ scale: 1 });
      if (dead) return void d.loadingTask.destroy();
      done.current.clear();
      setSize({ w: v.width, h: v.height });
      setScale((box.current!.clientWidth - 40) / v.width);
      setDoc(d);
    })().catch(() => !dead && setErr("Could not load this PDF."));
    return () => { dead = true; d?.loadingTask.destroy(); };
  }, [id]);

  function render(n: number) {
    if (!done.current.has(n)) done.current.set(n, (async () => {
      const lib = await import("pdfjs-dist");
      const el = box.current!.querySelector<HTMLElement>(`[data-page="${n}"]`)!;
      const page = await doc!.getPage(n);
      const v = page.getViewport({ scale }), dpr = window.devicePixelRatio || 1;
      el.style.width = `${v.width}px`; el.style.height = `${v.height}px`;
      const canvas = el.querySelector("canvas")!, layer = el.querySelector<HTMLElement>(".textLayer")!;
      canvas.width = v.width * dpr; canvas.height = v.height * dpr;
      await page.render({ canvas, viewport: v, transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0] }).promise;
      layer.replaceChildren();
      await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport: v }).render();
    })().catch((e) => { done.current.delete(n); console.error("pdf page", n, e); }));
    return done.current.get(n)!;
  }

  useEffect(() => {
    if (!doc) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && render(+(e.target as HTMLElement).dataset.page!)), { root: box.current, rootMargin: "600px" });
    box.current!.querySelectorAll("[data-page]").forEach((p) => io.observe(p));
    return () => io.disconnect();
  }, [doc, scale]);

  useImperativeHandle(ref, () => ({
    async goTo(n, find) {
      const el = box.current?.querySelector<HTMLElement>(`[data-page="${n}"]`);
      if (!doc || !el) return;
      await render(n);
      const range = find ? findRange(el.querySelector(".textLayer")!, find) : null;
      if (range && "highlights" in CSS) CSS.highlights.set("quote", new Highlight(range));
      const top = (range ?? el).getBoundingClientRect().top - box.current!.getBoundingClientRect().top;
      box.current!.scrollBy({ top: top - (range ? 120 : 10), behavior: "smooth" });
    },
  }), [doc, scale]);

  return (
    <div className="pdf" ref={box} onMouseUp={() => { const t = getSelection()?.toString().trim(); if (t) onSelect(t.slice(0, 4000)); }}>
      {err && <p className="err">{err}</p>}
      {!doc && !err && <p className="muted">Getting the PDF from arXiv…</p>}
      {doc && Array.from({ length: doc.numPages }, (_, i) => (
        <div key={i} data-page={i + 1} className="page" style={{ width: size.w * scale, height: size.h * scale, ["--total-scale-factor" as string]: scale }}>
          <canvas /><div className="textLayer" />
        </div>))}
    </div>
  );
}
