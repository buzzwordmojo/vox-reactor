import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { Providers } from "./providers";
import { SiteHeader } from "@/components/site-header";
import { VoiceBar } from "@/components/voice-bar";
import { schemeBootScript } from "@/lib/theme";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display-face",
});
const body = Inter({ subsets: ["latin"], variable: "--font-body-face" });
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-face",
});

export const metadata: Metadata = {
  title: "Vox Reactor — talk to this website",
  description:
    "A live demo of Vox Reactor, a React library for driving web apps by voice.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#121110" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: schemeBootScript }} />
      </head>
      <body className="min-h-screen font-sans">
        <Providers>
          <SiteHeader />
          <main id="content" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-44 pt-6 outline-none sm:px-5 sm:pb-48 sm:pt-10">
            {children}
          </main>
          <VoiceBar />
          {/* Our own toasts echo tool results; keep them out of the live-region relay. */}
          <div data-vox-ignore>
            <Toaster position="top-center" richColors closeButton />
          </div>
        </Providers>
      </body>
    </html>
  );
}
