import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Manrope } from "next/font/google";
import "./globals.css";
import { siteOrigin } from "@/lib/agent-discovery";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

const description =
  "Track brand mentions, competitors and citations in ChatGPT, Gemini and Google AI Mode. Try 107 sample answers for free. Live tracking uses your own API keys.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: "Free Prompt Tracker for AI Search | GEO/AEO Tracker",
  description,
  openGraph: {
    title: "Free Prompt Tracker for AI Search | GEO/AEO Tracker",
    description,
    type: "website",
    url: "/",
    siteName: "GEO/AEO Tracker",
  },
};

/** Inline script to apply theme before first paint — prevents flash */
const themeScript = `(function(){try{var t=localStorage.getItem('sovereign-theme');if(t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme:dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${manrope.variable} ${jetbrainsMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
