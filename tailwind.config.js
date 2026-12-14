/** @type {import('tailwindcss').Config} */
// O projeto usa Tailwind CSS v4 (plugin do Vite): o tema vive em
// src/index.css (@theme + variáveis). Este arquivo apenas documenta os
// tokens da identidade DuoEstudo para editores e ferramentas.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#09090B",
        surface: "#111114",
        nathaly: "#8B5CF6",
        camille: "#2563EB",
        "camille-accent": "#3B82F6",
      },
      fontFamily: {
        display: ['"Sora"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
