"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { setTheme, syncNow } from "./actions";

// four tabs: Progress (the trends) lives with Runs (what happened)
const TABS = [["/", "Today"], ["/plan", "Plan"], ["/runs", "Runs"], ["/race", "Race"]] as const;
const TAB_ICON: Record<string, React.ReactNode> = {
  "/": <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />,
  "/plan": <path d="M4 5h16v15H4zM4 9h16M9 3v4M15 3v4M8 13h3M8 16h6" />,
  "/runs": <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
  "/race": <path d="M5 21V4M5 4h12l-2 4 2 4H5" />,
};
const TITLE: [string, string][] = [["/plan", "Plan"], ["/runs", "Runs"], ["/progress", "Runs"], ["/race", "Race"], ["/settings", "Settings"]];
export type Theme = "auto" | "light" | "dark";
const NEXT: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };
const NAME: Record<Theme, string> = { auto: "Auto", light: "Light", dark: "Dark" };

function Icon({ t }: { t: Theme }) {
  const p = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, "aria-hidden": true };
  if (t === "light") return <svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
  if (t === "dark") return <svg {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" /></svg>;
}

/** Auto → Light → Dark. Applied at once on the page, and saved as a cookie for the next load. */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const [t, setT] = useState<Theme>(initial);
  const [, start] = useTransition();
  const next = NEXT[t];
  return (
    <button type="button" className="theme" aria-label={`Theme: ${NAME[t]}. Switch to ${NAME[next]}`} title={`Theme: ${NAME[t]}`}
      onClick={e => {
        if (e.detail > 0) e.currentTarget.blur();   // a tap or click: no focus ring left behind; keyboard keeps it
        setT(next);
        if (next === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
        start(() => setTheme(next));
      }}>
      <Icon t={t} />
    </button>
  );
}

export function Tabs() {
  const path = usePathname();
  if (path === "/login") return null;
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map(([href, label]) => {
        const on = href === "/" ? path === "/" : href === "/runs" ? path.startsWith("/runs") || path.startsWith("/progress") : path.startsWith(href);
        return <Link key={href} href={href} aria-current={on ? "page" : undefined}>
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TAB_ICON[href]}</svg>
          <span>{label}</span></Link>;
      })}
    </nav>
  );
}

/** One header on every page: where you are, how fresh the data is (tap to sync), the theme and Settings. */
export function AppHeader({ today, synced, theme }: { today: string; synced: string | null; theme: Theme }) {
  const path = usePathname();
  const [pending, start] = useTransition();
  if (path === "/login") return null;
  const title = TITLE.find(([p]) => path.startsWith(p))?.[1] ?? "Today";
  return (
    <header className="app-head">
      <h1>{title}{title === "Today" && <span className="muted"> · {today}</span>}</h1>
      <div className="row nowrap">
        <button type="button" className="sync-state small" disabled={pending} onClick={() => start(() => syncNow())}
          aria-label={pending ? "Syncing" : `${synced ?? "Never synced"}. Sync now`}>
          <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true"
            className={pending ? "spin" : undefined}><path d="M13 8a5 5 0 1 1-1.5-3.6" /><path d="M13 2.5v3h-3" /></svg>
          <span>{pending ? "Syncing…" : synced ?? "Never synced"}</span>
        </button>
        <ThemeToggle initial={theme} />
        <Link href="/settings" className="theme" aria-label="Settings" aria-current={path.startsWith("/settings") ? "page" : undefined}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>
        </Link>
      </div>
    </header>
  );
}
