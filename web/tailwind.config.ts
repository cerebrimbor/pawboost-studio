import type { Config } from "tailwindcss";

/** Warm off-white page. Green for actions, blush for warmth, coral only for money given and the logo heart. */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: "#FDF9F7",
        ink: "#1F352C",
        muted: "#5A625D",
        line: "#E8DED9",
        field: "#8A807B",
        leaf: { DEFAULT: "#1F6B50", dark: "#17523D", soft: "#E4F0E9" },
        blush: "#FBE7DF",
        coral: "#E0705A",
        danger: "#A61B2B",
      },
      fontFamily: {
        sans: ["var(--font-onest)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
