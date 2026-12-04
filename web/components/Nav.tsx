"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeButton } from "@/components/ThemeButton";
import { supabase, useSignedIn } from "@/lib/api";

export function Nav() {
  const path = usePathname(), signedIn = useSignedIn();
  const app = path !== "/login" && path !== "/";
  return (
    <header className="nav">
      <nav className="island">
        <Link href="/" className="brand">Paper Compass</Link>
        {app && <>
          <Link href="/dashboard" className={path === "/dashboard" ? "on" : ""}>Dashboard</Link>
          <Link href="/discover" className={path === "/discover" ? "on" : ""}>Discover</Link>
          <Link href="/map" className={path === "/map" ? "on" : ""}>Map</Link>
          <Link href="/ask" className={path === "/ask" ? "on" : ""}>Ask</Link>
        </>}
      </nav>
      <div className="navend">
        {path === "/" && <div className="island">{signedIn ? <Link href="/dashboard">Dashboard</Link> : <Link href="/login">Log in</Link>}</div>}
        {app && <div className="island"><button className="link" onClick={async () => { await supabase.auth.signOut(); location.href = "/login"; }}>Log out</button></div>}
        <ThemeButton />
        {app && <Link href="/onboarding" className={`theme ${path === "/onboarding" ? "on" : ""}`} aria-label="Profile" title="Profile">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" /></svg>
        </Link>}
      </div>
    </header>
  );
}
