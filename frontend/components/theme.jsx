"use client";
// next-themes: stores the choice (light / dark / system) in localStorage and sets class="dark" on
// <html> with a tiny inline script BEFORE the page paints, so there is no light-to-dark flash.
import { useEffect, useState } from "react";
import { ThemeProvider as NextThemes, useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeProvider({ children }) {
  return (
    <NextThemes attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemes>
  );
}

const NEXT = { system: "light", light: "dark", dark: "system" };
const ICON = { light: Sun, dark: Moon, system: Monitor };

/** Cycles system -> light -> dark. */
export function ThemeToggle({ className }) {
  const { theme, setTheme } = useTheme();
  // The server cannot know the stored theme, so render a neutral icon until mounted (avoids a hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? theme ?? "system" : "system";
  const Icon = ICON[current];
  return (
    <Button
      variant="icon"
      size="icon"
      className={className}
      onClick={() => setTheme(NEXT[current])}
      aria-label={`Theme: ${current}. Switch to ${NEXT[current]}`}
      title={`Theme: ${current}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </Button>
  );
}
