import "./globals.css";
import { Inter } from "next/font/google";
import { ThemeProvider } from "@/components/theme";

// next/font downloads Inter at BUILD time and serves it from this site (no request to Google from the
// visitor's browser). It also generates a size-matched fallback font, so text does not jump when the
// real font arrives (no layout shift). `variable` exposes it as --font-sans for tailwind.config.js.
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });

export const metadata = { title: "OrgPortal", description: "Multi-organization school portal" };

export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: next-themes adds class="dark" before React hydrates, on purpose.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <ThemeProvider>
          <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="absolute -left-24 -top-24 h-96 w-96 animate-float rounded-full bg-violet-600/20 blur-3xl" />
            <div className="absolute -bottom-32 right-0 h-[28rem] w-[28rem] animate-float rounded-full bg-cyan-500/15 blur-3xl [animation-delay:-4s]" />
            <div className="absolute left-1/2 top-1/3 h-72 w-72 animate-float rounded-full bg-indigo-500/10 blur-3xl [animation-delay:-2s]" />
          </div>
          {/* AuthProvider lives in the (auth) and (portal) group layouts: the portal one starts with the server-verified user. */}
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
