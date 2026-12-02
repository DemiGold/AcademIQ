/** @type {import('tailwindcss').Config} */
import typography from "@tailwindcss/typography";

const FONT_STACK = [
  '"Inter Variable"',
  "Inter",
  "-apple-system",
  "BlinkMacSystemFont",
  '"Segoe UI"',
  "Roboto",
  "sans-serif",
];

// Colors are CSS variables (so light/dark can swap them). Tailwind can't apply
// opacity modifiers like bg-brand-primary/10 to a bare var(), so mix with
// transparent instead.
const v = (name) => ({ opacityValue }) =>
  opacityValue === undefined
    ? `var(${name})`
    : `color-mix(in srgb, var(${name}) calc(${opacityValue} * 100%), transparent)`;

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    // Fixed px type scale. Replaces Tailwind's rem defaults so text renders
    // at the same size everywhere. 12px is the floor: nothing smaller.
    fontSize: {
      xs: ["12px", { lineHeight: "16px" }],
      sm: ["14px", { lineHeight: "20px" }],
      base: ["16px", { lineHeight: "24px" }],
      lg: ["18px", { lineHeight: "26px" }],
      xl: ["20px", { lineHeight: "28px" }],
      "2xl": ["24px", { lineHeight: "32px" }],
      "3xl": ["30px", { lineHeight: "36px" }],
      "4xl": ["36px", { lineHeight: "40px" }],
      "5xl": ["48px", { lineHeight: "1" }],
      "6xl": ["60px", { lineHeight: "1" }],
    },
    extend: {
      fontFamily: {
        sans: FONT_STACK,
      },
      colors: {
        bg: {
          primary: v("--bg-primary"),
          secondary: v("--bg-secondary"),
          tertiary: v("--bg-tertiary"),
          border: v("--bg-border"),
        },
        brand: {
          primary: v("--brand-primary"),
          secondary: v("--brand-secondary"),
          accent: v("--brand-accent"),
          success: v("--brand-success"),
          danger: v("--brand-danger"),
          warning: v("--brand-warning"),
        },
        text: {
          primary: v("--text-primary"),
          secondary: v("--text-secondary"),
          muted: v("--text-muted"),
          body: v("--text-body"),
        },
      },
    },
  },
  plugins: [typography],
};
