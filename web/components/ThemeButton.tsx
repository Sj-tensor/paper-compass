"use client";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/** Sun/moon button. The new theme spreads out from the button as a circle. */
export function ThemeButton() {
  const [dark, setDark] = useState<boolean | null>(null); // null until we are in the browser
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const root = document.documentElement;
    const apply = () => {
      const next = root.dataset.theme !== "dark"; // read here: this runs later, after earlier clicks
      root.dataset.theme = next ? "dark" : "light";
      localStorage.setItem("theme", root.dataset.theme);
      flushSync(() => setDark(next));
    };
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
    const b = e.currentTarget.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 550, easing: "cubic-bezier(.4, 0, .2, 1)", pseudoElement: "::view-transition-new(root)" },
    )).catch(() => {}); // a fast second click skips the first animation
  }

  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 300, damping: 22 }}>
      <motion.button className="theme" aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={toggle} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.9 }}>
        <AnimatePresence initial={false}>
          {dark !== null && (
            <motion.svg key={dark ? "moon" : "sun"} viewBox="0 0 24 24" width={19} height={19} aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
              initial={{ rotate: -90, scale: 0, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: 90, scale: 0, opacity: 0 }}>
              {dark ? <path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z" />
                : <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>}
            </motion.svg>)}
        </AnimatePresence>
      </motion.button>
    </MotionConfig>
  );
}
