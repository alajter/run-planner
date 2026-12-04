import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Geist } from "next/font/google";
import "./globals.css";
import { AppHeader, Tabs } from "./tabs";
import { COOKIE, valid } from "@/lib/session";
import { lastSync } from "@/lib/sync";
import { timeZone } from "@/lib/secrets";
import { dateShort, dow, today } from "@/lib/dates";

// Geist for everything, figures tabular; self-hosted by next/font at build time
const sans = Geist({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "Run Planner",
  description: "My plan, my runs, my progress.",
  appleWebApp: { capable: true, title: "Run Planner", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0b0c" }, { media: "(prefers-color-scheme: light)", color: "#fafaf9" }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const theme = jar.get("theme")?.value;
  // the header's facts only for a signed-in viewer (or the demo): the sign-in page shows nothing of the data
  const signedIn = process.env.DEMO === "1" || await valid(jar.get(COOKIE)?.value);
  let head: { today: string; synced: string | null } | null = null;
  if (signedIn) {
    try {
      const { tz } = await timeZone();
      const t = today(), last = await lastSync();
      const d = last ? new Date(last) : null;
      const day = d ? new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d) : null;
      const synced = d ? `Synced ${day === t ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(d) : dateShort(day!)}` : null;
      head = { today: `${dow(t)} ${dateShort(t)}`, synced };
    } catch { head = null; }
  }
  return (
    <html lang="en" className={sans.variable} data-theme={theme === "light" || theme === "dark" ? theme : undefined}>
      <body>
        {process.env.DEMO === "1" && <p className="small muted" style={{ textAlign: "center", margin: "8px 16px 0" }}>Demo: a made-up runner, not a real person.</p>}
        {head && <AppHeader today={head.today} synced={head.synced} theme={theme === "light" || theme === "dark" ? theme : "auto"} />}
        {children}
        <Tabs />
      </body>
    </html>
  );
}
