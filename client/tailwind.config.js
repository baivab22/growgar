/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Open Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Poppins"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"Space Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        // Every neutral and brand colour is a CSS variable, so toggling
        // `.dark` on <html> re-themes the entire app without duplicate JSX.
        slate: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => [
            shade,
            `rgb(var(--slate-${shade}) / <alpha-value>)`,
          ])
        ),
        gray: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((shade) => [
            shade,
            `rgb(var(--slate-${shade}) / <alpha-value>)`,
          ])
        ),
        // Teal = navigation / trust. Amber = action / emphasis.
        purple: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [
            shade,
            `rgb(var(--teal-${shade}) / <alpha-value>)`,
          ])
        ),
        pink: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [
            shade,
            `rgb(var(--ember-${shade}) / <alpha-value>)`,
          ])
        ),
        ink: "rgb(var(--ink-rgb) / <alpha-value>)",
        paper: "rgb(var(--paper-rgb) / <alpha-value>)",
        canvas: "rgb(var(--canvas-rgb) / <alpha-value>)",
        card: "rgb(var(--card-rgb) / <alpha-value>)",
        line: "rgb(var(--line-rgb) / <alpha-value>)",
        accent: "rgb(var(--accent-rgb) / <alpha-value>)",
        "accent-dark": "rgb(var(--accent-dark-rgb) / <alpha-value>)",
        lime: "rgb(var(--lime-rgb) / <alpha-value>)",
        cobalt: "rgb(var(--cobalt-rgb) / <alpha-value>)",
        danger: "rgb(var(--danger-rgb) / <alpha-value>)",
      },
      fontSize: {
        xs: ["14px", "21px"],
        sm: ["15px", "24px"],
        base: ["16px", "26px"],
        lg: ["18px", "29px"],
        "course-details-heading-small": ["30px", "38px"],
        "course-details-heading-large": ["44px", "50px"],
        "home-heading-small": ["40px", "46px"],
        "home-heading-large": ["68px", "72px"],
        default: ["16px", "26px"],
      },
      gridTemplateColumns: {
        auto: "repeat(auto-fit, minmax(200px, 1fr))",
      },
      spacing: {
        "section-height": "500px",
      },
      maxWidth: {
        "course-card": "424px",
      },
      // Soft elevation replaces the old flat offset-shadow language. Keys stay
      // so existing class names continue to work across the app.
      boxShadow: {
        "custom-card": "var(--shadow-soft)",
        hard: "var(--shadow-lift)",
        "hard-sm": "var(--shadow-soft)",
        "hard-lg": "var(--shadow-lift)",
        "hard-accent": "var(--shadow-accent)",
      },
      borderRadius: {
        card: "var(--radius-card)",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0) rotate(-2deg)" },
          "50%": { transform: "translateY(-8px) rotate(-2deg)" },
        },
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.25" },
        },
      },
      animation: {
        marquee: "marquee 28s linear infinite",
        float: "float 7s ease-in-out infinite",
        blink: "blink 1.4s steps(2, end) infinite",
      },
    },
  },
  plugins: [],
};
