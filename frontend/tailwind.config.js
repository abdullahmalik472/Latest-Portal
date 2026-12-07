const { fontFamily } = require("tailwindcss/defaultTheme");

// shadcn-style theme: every colour a component uses is a CSS variable defined in app/globals.css
// (:root = light, .dark = dark). Components say "bg-card text-foreground", never "bg-slate-900",
// so switching theme only swaps the variables. darkMode "class": next-themes puts .dark on <html>.
const token = (name) => `hsl(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        background: token("background"),
        foreground: token("foreground"),
        card: { DEFAULT: token("card"), foreground: token("card-foreground") },
        popover: { DEFAULT: token("popover"), foreground: token("popover-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        accent: { DEFAULT: token("accent"), foreground: token("accent-foreground") },
        primary: { DEFAULT: token("primary"), foreground: token("primary-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
      },
      borderRadius: { lg: "var(--radius)", xl: "calc(var(--radius) + 4px)", "2xl": "calc(var(--radius) + 8px)" },
      // next/font exposes the self-hosted Inter as --font-sans (app/layout.jsx).
      fontFamily: { sans: ["var(--font-sans)", ...fontFamily.sans] },
      keyframes: {
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-14px)" } },
        rise: { from: { opacity: 0, transform: "translateY(12px)" }, to: { opacity: 1, transform: "none" } },
        "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
        "zoom-in": { from: { opacity: 0, transform: "translate(-50%, -48%) scale(.96)" }, to: { opacity: 1, transform: "translate(-50%, -50%)" } },
      },
      animation: {
        float: "float 8s ease-in-out infinite",
        rise: "rise .5s ease-out both",
        "fade-in": "fade-in .15s ease-out",
        "zoom-in": "zoom-in .2s ease-out",
      },
    },
  },
  plugins: [],
};
