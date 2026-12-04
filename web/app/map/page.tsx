"use client";
import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { Legend, PaperMap, type MapLink, type MapPaper } from "@/components/PaperMap";
import { api, type Paper } from "@/lib/api";

export default function MapPage() {
  const [g, setG] = useState<{ papers: MapPaper[]; links: MapLink[] }>();
  const [err, setErr] = useState("");
  useEffect(() => {
    api<{ papers: Paper[]; links: MapLink[] }>("/map").then((d) => setG({ ...d, papers: d.papers.map((p) => ({ ...p, key: p.id, note: p.reasons[0] })) })).catch((e) => {
      if (e.message.includes("onboarding")) location.href = "/onboarding";
      else setErr(e.message);
    });
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <main className="map">
        <div className="maphead">
          <h1>Paper map</h1>
          {err && <p className="err">{err}</p>}
          {!g && !err && <p className="muted">Loading…</p>}
          {g && <Legend fields={g.papers.map((p) => p.field)} />}
        </div>
        {g && <PaperMap {...g} top={70} />}
      </main>
    </MotionConfig>
  );
}
