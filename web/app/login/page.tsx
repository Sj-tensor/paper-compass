"use client";
import { useEffect, useState } from "react";
import { Sketch } from "@/components/Sketch";
import { supabase } from "@/lib/api";

export default function Login() {
  const [signup, setSignup] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setSignup(location.hash === "#new"), []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cred = { email: String(f.get("email")), password: String(f.get("password")) };
    const { error } = signup ? await supabase.auth.signUp(cred) : await supabase.auth.signInWithPassword(cred);
    if (error) setErr(error.message);
    else location.href = "/dashboard";
  }
  return (
    <main className="narrow">
      <h1>Find your next paper</h1>
      <p className="muted">Recommendations, research questions, and chat with any arXiv paper.</p>
      <Sketch>
        <form onSubmit={submit}>
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" minLength={6} required /></label>
          {err && <p className="err">{err}</p>}
          <button className="btn">{signup ? "Sign up" : "Log in"}</button>
          <button type="button" className="link" onClick={() => setSignup(!signup)}>{signup ? "I have an account" : "Make an account"}</button>
        </form>
      </Sketch>
    </main>
  );
}
