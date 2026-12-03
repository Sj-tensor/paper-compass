import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = { title: "Paper Compass", description: "Find, ask about, and chat with research papers" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme=localStorage.theme||'light'" }} /></head>
      <body><Nav />{children}</body>
    </html>
  );
}
