import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/app/**/*.{ts,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: "1.25rem",
        sm: "1.5rem",
        lg: "2rem",
      },
      screens: {
        "2xl": "1280px",
      },
    },
    extend: {
      colors: {
        brand: {
          50: "#EEF7F3",
          100: "#D7ECE3",
          200: "#AFD9C8",
          300: "#7EC0A8",
          400: "#4CA287",
          500: "#2A866B",
          600: "#176B56",
          700: "#125646",
          800: "#0F4438",
          900: "#0C372E",
          950: "#06201A",
        },
        paper: "#FBFAF6",
        sand: {
          50: "#FAF8F3",
          100: "#F4F0E6",
          200: "#E9E2D2",
          300: "#D9CEB6",
        },
        coral: {
          50: "#FDF2EE",
          100: "#FBE2DA",
          200: "#F6C5B7",
          300: "#EE9F8A",
          400: "#E57B60",
          500: "#D85F43",
          600: "#BC482F",
          700: "#9A3825",
        },
        amber: {
          50: "#FEF8EC",
          100: "#FCEFD2",
          200: "#F8DCA3",
          500: "#D99A2B",
          600: "#B97C1B",
          700: "#945F16",
        },
      },
      fontFamily: {
        sans: ["Manrope Variable", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Newsreader Variable", "Georgia", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(6,32,26,0.04), 0 12px 32px -18px rgba(6,32,26,0.18)",
        lift: "0 2px 4px rgba(6,32,26,0.05), 0 24px 48px -24px rgba(6,32,26,0.28)",
        soft: "0 1px 2px rgba(6,32,26,0.05)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.55" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.35s ease-out both",
        "pulse-soft": "pulse-soft 2.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
