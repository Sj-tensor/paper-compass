"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/api";

export function Nav() {
  const path = usePathname();
  const toggle = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
  };
  return (
    <header className="nav">
      <nav className="island">
        <Link href="/" className="brand">Paper Compass</Link>
        {path !== "/login" && <>
          <Link href="/" className={path === "/" ? "on" : ""}>Dashboard</Link>
          <Link href="/ask" className={path === "/ask" ? "on" : ""}>Ask</Link>
          <Link href="/onboarding" className={path === "/onboarding" ? "on" : ""}>Profile</Link>
        </>}
      </nav>
      <div className="island">
        {path !== "/login" && <button className="link" onClick={async () => { await supabase.auth.signOut(); location.href = "/login"; }}>Log out</button>}
        <button className="link" aria-label="Change theme" onClick={toggle}>☀</button>
      </div>
    </header>
  );
}
