import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

export const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!);
export const API = process.env.NEXT_PUBLIC_API_URL!;

export type Paper = { id: string; title: string; abstract: string; authors: string; category: string; field: string; year: number; cited_by: number; reasons: string[] };
export type Profile = { name: string; university: string; scholar_url: string; openalex_id: string | null; interests: string[]; fields: string[] };
export const FIELDS = ["Computer Science", "Physics", "Mathematics", "Statistics", "Electrical Engineering"];

export async function token() {
  return (await supabase.auth.getSession()).data.session?.access_token ?? "";
}

export function useSignedIn() {
  const [on, setOn] = useState(false);
  useEffect(() => { token().then((t) => setOn(!!t)); }, []);
  return on;
}

async function call(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` } });
  if (r.status === 401) location.href = "/login";
  if (!r.ok) {
    const d = (await r.json().catch(() => ({}))).detail;
    throw new Error(typeof d === "string" ? d : "Something went wrong");
  }
  return r;
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  return (await call(path, { method, body: body ? JSON.stringify(body) : undefined })).json();
}

/** POST, then read server-sent events. */
export async function stream(path: string, body: unknown, on: (ev: any) => void, signal?: AbortSignal) {
  const reader = (await call(path, { method: "POST", body: JSON.stringify(body), signal })).body!.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buf += value;
    const parts = buf.split("\n\n");
    buf = parts.pop()!;
    for (const p of parts) if (p.startsWith("data: ")) on(JSON.parse(p.slice(6)));
  }
}
