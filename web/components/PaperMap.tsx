"use client";
import { forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationNodeDatum } from "d3-force";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { FIELDS } from "@/lib/api";

/** `key` is unique on the map. `id` is the arXiv id, or null if there is no PDF to chat with. */
export type MapPaper = { key: string; id: string | null; title: string; authors: string; year: number; abstract: string; field?: string; cited_by?: number; note?: string; match?: number; url?: string };
export type MapLink = { source: string; target: string };

type Node = MapPaper & SimulationNodeDatum & { r: number; hw: number; hub?: boolean; label: string };
type Edge = { source: Node; target: Node; hub: boolean };

const COLORS = ["#6b66e8", "#f0702a", "#37b24d", "#228be6", "#e0407b"]; // same order as FIELDS
const color = (f?: string) => COLORS[FIELDS.indexOf(f ?? "")] ?? "#8a9099";
const shade = (f?: string) => `url(#shade${FIELDS.indexOf(f ?? "")})`;
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

function build(papers: MapPaper[], links: MapLink[], hub?: string, numbered?: boolean) {
  const nodes: Node[] = papers.map((p, i) => {
    const label = (numbered ? `${i + 1}. ` : "") + cut(p.title, 24);
    return { ...p, label, r: 7 + Math.min(11, Math.log10((p.cited_by ?? 0) + 1) * 2.2), hw: label.length * 3.1 + 8 };
  });
  const at = new Map(nodes.map((n) => [n.key, n]));
  const edges: Edge[] = links.flatMap((l) => { const source = at.get(l.source), target = at.get(l.target); return source && target ? [{ source, target, hub: false }] : []; });
  if (hub) {
    const h: Node = { key: "hub", id: null, title: hub, label: cut(hub, 34), authors: "", year: 0, abstract: "", r: 16, hw: 110, hub: true, fx: 0, fy: 0 };
    edges.unshift(...nodes.map((n) => ({ source: h, target: n, hub: true })));
    nodes.push(h);
  }
  return { nodes, edges, fields: hub ? [] : FIELDS.filter((f) => papers.some((p) => p.field === f)) };
}
type Graph = ReturnType<typeof build>;

/** Keep the dots and their labels from lying on top of each other. */
function spread(nodes: Node[]) {
  for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++) {
    const a = nodes[i], b = nodes[j], dx = a.x! - b.x! || 0.1, dy = a.y! - b.y! || 0.1;
    const ox = a.hw + b.hw - Math.abs(dx), oy = a.r + b.r + 26 - Math.abs(dy);
    if (ox <= 0 || oy <= 0) continue;
    if (oy < ox) { const s = Math.sign(dy) * oy * 0.2; a.vy! += s; b.vy! -= s; }
    else { const s = Math.sign(dx) * ox * 0.2; a.vx! += s; b.vx! -= s; }
  }
}

function simulate({ nodes, edges, fields }: Graph, calm: boolean, still: () => boolean) {
  const best = Math.max(0, ...nodes.map((n) => n.match ?? 0)), R = 40 * Math.sqrt(nodes.length);
  const angle = (n: Node) => (fields.indexOf(n.field!) / fields.length) * 2 * Math.PI + Math.PI;
  const pull = fields.length > 1 ? 0.14 : 0.06;
  const sim = forceSimulation(nodes)
    // around a question, a better match sits closer
    .force("link", forceLink<Node, any>(edges.map((e) => ({ ...e }))).distance((e) => (e.hub ? 130 + (best - (e.target.match ?? best - 20)) * 9 : 130)).strength((e) => (e.hub ? 0.5 : 0.03)))
    .force("charge", forceManyBody().strength(-220))
    .force("x", forceX<Node>((n) => (fields.length > 1 ? R * 1.6 * Math.cos(angle(n)) : 0)).strength(pull))
    .force("y", forceY<Node>((n) => (fields.length > 1 ? R * Math.sin(angle(n)) : 0)).strength(pull * 1.2))
    .force("spread", () => spread(nodes));
  if (calm) return sim.stop().tick(400);
  return sim.alphaTarget(0.02).force("drift", () => {
    if (still()) return; // an open box must not move away from the mouse
    const t = performance.now() / 1000;
    nodes.forEach((n, i) => { n.vx! += Math.cos(t * 0.5 + i * 1.7) * 0.07; n.vy! += Math.sin(t * 0.6 + i * 2.3) * 0.07; });
  });
}

/** A live map of papers. Drag dots, drag the background, zoom, click a dot to read about it. */
export function PaperMap({ papers, links, hub, numbered, top = 0, onRead }: { papers: MapPaper[]; links: MapLink[]; hub?: string; numbered?: boolean; top?: number; onRead?: (key: string) => void }) {
  const calm = !!useReducedMotion();
  const g = useMemo(() => build(papers, links, hub, numbered), [papers, links, hub, numbered]);
  const [pick, setPick] = useState<Node>();
  const [over, setOver] = useState<Node>();
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), card = useRef<HTMLDivElement>(null);
  const sim = useRef<Simulation<Node, undefined>>(undefined);
  const cam = useRef({ x: 0, y: 0, k: 0.2, auto: true });
  const picked = useRef<Node>(undefined);
  const draw = useRef(() => {});
  const hold = useRef<{ x: number; y: number; moved: boolean; node?: Node }>(undefined);
  const touch = useRef(new Map<number, { x: number; y: number }>());

  useLayoutEffect(() => {
    const s = svg.current!, b = box.current!, c = cam.current, world = s.querySelector<SVGGElement>(".world")!;
    const dots = s.querySelectorAll<SVGGElement>(".node"), lines = s.querySelectorAll<SVGPathElement>(".edge"), halos = s.querySelectorAll<SVGGElement>(".halo");
    c.auto = true; picked.current = undefined; setPick(undefined); setOver(undefined);
    draw.current = () => {
      const W = b.clientWidth, H = b.clientHeight;
      if (!W || !H) return;
      if (c.auto) {
        const l = Math.min(...g.nodes.map((n) => n.x! - n.hw)), r = Math.max(...g.nodes.map((n) => n.x! + n.hw));
        const t = Math.min(...g.nodes.map((n) => n.y! - n.r)), m = Math.max(...g.nodes.map((n) => n.y! + n.r + 20)), free = H - top;
        const k = Math.min(1.3, (W - 40) / (r - l), (free - 40) / (m - t)), f = calm ? 1 : 0.09;
        c.k += (k - c.k) * f; c.x += (W / 2 - ((l + r) / 2) * k - c.x) * f; c.y += (top + free / 2 - ((t + m) / 2) * k - c.y) * f;
      }
      world.setAttribute("transform", `translate(${c.x} ${c.y}) scale(${c.k})`);
      s.classList.toggle("far", c.k < 0.5);
      b.style.backgroundPosition = `${c.x}px ${c.y}px`;
      dots.forEach((el, i) => el.setAttribute("transform", `translate(${g.nodes[i].x} ${g.nodes[i].y})`));
      lines.forEach((el, i) => {
        const { source: p, target: q, hub } = g.edges[i], bend = hub ? 0 : 0.12;
        el.setAttribute("d", `M${p.x} ${p.y}Q${(p.x! + q.x!) / 2 - (q.y! - p.y!) * bend} ${(p.y! + q.y!) / 2 + (q.x! - p.x!) * bend} ${q.x} ${q.y}`);
      });
      halos.forEach((el, i) => {
        const ns = g.nodes.filter((n) => n.field === g.fields[i]), x = ns.reduce((a, n) => a + n.x!, 0) / ns.length, y = ns.reduce((a, n) => a + n.y!, 0) / ns.length;
        el.setAttribute("transform", `translate(${x} ${y}) scale(${Math.max(110, ...ns.map((n) => Math.hypot(n.x! - x, n.y! - y))) * 1.25})`);
      });
      const n = picked.current, el = card.current!;
      if (n && W >= 560) {
        const x = n.x! * c.k + c.x, y = n.y! * c.k + c.y, gap = n.r * c.k + 14, w = el.offsetWidth, h = el.offsetHeight;
        const left = x + gap + w < W - 8 ? x + gap : x - gap - w;
        el.style.transform = `translate(${Math.round(Math.max(8, Math.min(W - w - 8, left)))}px, ${Math.round(Math.max(8, Math.min(H - h - 8, y - h / 2)))}px)`;
      } else el.style.transform = "";
    };
    const run = (sim.current = simulate(g, calm, () => !!picked.current).on("tick", () => draw.current()));
    draw.current();
    const ro = new ResizeObserver(() => draw.current());
    ro.observe(b);
    return () => { run.stop(); ro.disconnect(); };
  }, [g, calm, top]);

  function zoom(x: number, y: number, by: number) {
    const c = cam.current, k = Math.min(4, Math.max(0.2, c.k * by));
    c.x = x - ((x - c.x) * k) / c.k; c.y = y - ((y - c.y) * k) / c.k; c.k = k; c.auto = false;
    draw.current();
  }
  function choose(n?: Node) { picked.current = n?.hub ? undefined : n; setPick(picked.current); }
  useEffect(() => { draw.current(); }, [pick]);

  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => { // React wheel events cannot stop the page scroll
      if ((e.target as Element).closest(".mapcard")) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && choose();
    el.addEventListener("wheel", wheel, { passive: false }); addEventListener("keydown", esc);
    return () => { el.removeEventListener("wheel", wheel); removeEventListener("keydown", esc); };
  }, []);

  function down(e: PointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    touch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const i = (e.target as Element).closest("[data-i]")?.getAttribute("data-i");
    hold.current = { x: e.clientX, y: e.clientY, moved: touch.current.size > 1, node: i ? g.nodes[+i] : undefined };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const h = hold.current, c = cam.current, old = touch.current.get(e.pointerId);
    if (!h || !old) return;
    const now = { x: e.clientX, y: e.clientY }, r = box.current!.getBoundingClientRect();
    touch.current.set(e.pointerId, now);
    if (touch.current.size === 2) {
      const o = [...touch.current].find(([id]) => id !== e.pointerId)![1];
      return zoom((now.x + o.x) / 2 - r.left, (now.y + o.y) / 2 - r.top, Math.hypot(now.x - o.x, now.y - o.y) / (Math.hypot(old.x - o.x, old.y - o.y) || 1));
    }
    if (!h.moved && Math.hypot(now.x - h.x, now.y - h.y) < 5) return;
    h.moved = true; c.auto = false;
    if (h.node) {
      h.node.fx = (now.x - r.left - c.x) / c.k; h.node.fy = (now.y - r.top - c.y) / c.k;
      if (calm) sim.current!.alpha(0.1).tick(1); else sim.current!.alphaTarget(0.25).restart();
    } else { c.x += now.x - old.x; c.y += now.y - old.y; }
    draw.current();
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const h = hold.current;
    touch.current.delete(e.pointerId);
    if (!h) return;
    if (!h.moved && e.type === "pointerup") choose(h.node);
    if (h.node && h.moved && !h.node.hub) { h.node.fx = h.node.fy = null; }
    if (!calm) sim.current!.alphaTarget(0.02);
    hold.current = undefined;
  }

  const focus = over && !over.hub ? over : pick;
  const near = new Set(focus && g.edges.filter((e) => e.source === focus || e.target === focus).flatMap((e) => [e.source, e.target]));
  const mid = () => [box.current!.clientWidth / 2, box.current!.clientHeight / 2] as const;

  return (
    <div className="pmap" ref={box}>
      <svg ref={svg} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <defs>
          {["#8a9099", ...COLORS].map((c, i) => <radialGradient key={c} id={`shade${i - 1}`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor={`color-mix(in srgb, ${c} 55%, white)`} /><stop offset=".55" stopColor={c} /><stop offset="1" stopColor={`color-mix(in srgb, ${c} 75%, black)`} /></radialGradient>)}
          {COLORS.map((c, i) => <radialGradient key={c} id={`halo${i}`}><stop offset="0" stopColor={c} stopOpacity=".2" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>)}
        </defs>
        <g className="world">
          {g.fields.map((f) => <g key={f} className="halo"><circle r="1" fill={`url(#halo${FIELDS.indexOf(f)})`} /></g>)}
          {g.edges.map((e) => {
            const on = e.source === focus || e.target === focus;
            return <path key={`${e.source.key}>${e.target.key}`} className={`edge ${on ? "on" : ""} ${e.hub ? "hub" : ""}`} style={{ stroke: on ? color(focus!.field) : undefined, opacity: focus && !on ? 0.08 : undefined }} />;
          })}
          {g.nodes.map((n, i) => (
            <g key={n.key} data-i={i} className={`node ${n === pick ? "pick" : ""} ${n.hub ? "hub" : ""}`} style={{ opacity: focus && n !== focus && !near.has(n) && !n.hub ? 0.22 : 1 }}
              {...(n.hub ? {} : { tabIndex: 0, role: "button", "aria-label": n.title, "aria-pressed": n === pick })}
              onPointerEnter={(e) => e.pointerType === "mouse" && !hold.current && setOver(n)} onPointerLeave={() => setOver(undefined)} onKeyDown={(e) => e.key === "Enter" && choose(n)}>
              <g className="pop" style={{ animationDelay: `${i * 18}ms` }}>
                <circle className="hit" r={n.r + 9} />
                <circle className="glow" r={n.r + 7} fill={n.hub ? "var(--ink)" : color(n.field)} />
                {n === pick && <circle className="ring" r={n.r + 4} stroke={color(n.field)} />}
                <circle className="dot" r={n.r} fill={n.hub ? "var(--ink)" : shade(n.field)} />
                {n.hub && <text className="mark" y="7">?</text>}
                <text className="lab" y={n.r + 15}>{n.label}</text>
              </g>
            </g>))}
        </g>
      </svg>
      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => zoom(...mid(), 1.3)}>+</button><button aria-label="Zoom out" onClick={() => zoom(...mid(), 1 / 1.3)}>−</button>
        <button aria-label="Show everything" title="Show everything" onClick={() => { cam.current.auto = true; draw.current(); }}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" /></svg></button>
      </div>
      <div className="mapcardat" ref={card}>
        <AnimatePresence mode="wait">
          {pick && (
            <motion.div key={pick.key} className="mapcard" role="dialog" aria-label={pick.title} initial={{ opacity: 0, scale: 0.92, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.08 } }} transition={{ type: "spring", stiffness: 420, damping: 28 }}>
              <button className="x" aria-label="Close" onClick={() => choose()}>
                <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M1 1l8 8M9 1L1 9" /></svg>
              </button>
              <b>{pick.title}</b>
              <span className="muted">{pick.authors.split(", ").slice(0, 2).join(", ")}{pick.authors.split(", ").length > 2 && " et al."}, {pick.year}</span>
              <p className="clamp">{pick.abstract}</p>
              {pick.note && <span className="reason">{pick.note}</span>}
              <span className="muted">Cites {g.edges.filter((e) => e.source === pick).length} and is cited by {g.edges.filter((e) => e.target === pick && !e.hub).length} on this map</span>
              <div className="go">
                {pick.id ? <Link className="solid" href={`/paper/${pick.id}`}>Chat with paper</Link> : pick.url && <a className="solid" href={pick.url} target="_blank" rel="noreferrer">Open at the publisher</a>}
                {onRead && <button className="ghost" onClick={() => onRead(pick.key)}>Read here</button>}
              </div>
            </motion.div>)}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Legend({ fields }: { fields: (string | undefined)[] }) {
  return <div className="legend">{FIELDS.filter((f) => fields.includes(f)).map((f) => <span key={f}><i style={{ background: color(f) }} />{f}</span>)}</div>;
}
