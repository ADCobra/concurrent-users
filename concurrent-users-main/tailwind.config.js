const color = (name) => `hsl(var(--${name}) / <alpha-value>)`
const pair = (name) => ({ DEFAULT: color(name), foreground: color(`${name}-foreground`) })

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      colors: {
        paper: color("paper"),
        sheet: color("sheet"),
        stone: { DEFAULT: color("stone"), dark: color("stone-dark") },
        ink: color("ink"),
        lilac: { DEFAULT: color("lilac"), dark: color("lilac-dark") },
        pine: color("pine"),
        border: color("border"),
        input: color("input"),
        ring: color("ring"),
        background: color("background"),
        foreground: color("foreground"),
        primary: pair("primary"),
        secondary: pair("secondary"),
        destructive: pair("destructive"),
        muted: pair("muted"),
        accent: pair("accent"),
        popover: pair("popover"),
        card: pair("card"),
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
