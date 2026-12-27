import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      /* Paleta del manual de identidad GRESANOVA:
         azul noche #1F2233 · azul pizarra #4A4E69 · oro #C3A25A ·
         crema #F1EFEA · niebla #D9DBE0 · acero #7B8089               */
      colors: {
        base: {
          950: "#10121C",
          900: "#161826", // fondo de la app
          850: "#1A1D2C",
          800: "#1F2233", // azul noche: superficie de tarjeta
          750: "#262A3E",
          700: "#2D3148", // elevado
          600: "#3B4060", // borde por defecto
          500: "#4A4E69", // azul pizarra: borde fuerte
        },

        /* Oro: solo acento (acciones, selección, cifras clave) */
        accent: {
          DEFAULT: "#C3A25A",
          soft: "#DCC48A",
          neon: "#EBD8A8",
          dim: "#453B27",
        },
        neon: { cyan: "#DCC48A", blue: "#8FB4DC", violet: "#B7A8DB" },

        /* Señales: tonos apagados para convivir con el oro sin confundirse */
        signal: {
          info: "#8FB4DC",
          ok: "#6CC49A",
          warn: "#EE9A5B",
          urgent: "#F0776B",
          gold: "#DCC48A",
        },
        green: { 300: "#8FD6B4", 400: "#6CC49A", 500: "#4FAE82" },
        purple: { 300: "#C8BCE6", 500: "#9886C9" },

        /* Grises cálidos que parten de la crema de la marca */
        gray: {
          50: "#FBFAF7",
          100: "#F1EFEA", // crema: texto principal
          200: "#E2E1E0",
          300: "#CDCFD7",
          400: "#B4B7C4",
          500: "#9A9EAF",
          600: "#8D91A9",
          700: "#787D97",
          800: "#33374F",
          900: "#1F2233",
        },
      },

      /* Pasos de opacidad extra: Tailwind solo trae múltiplos de 5 y
         los tintes de las tarjetas/badges necesitan valores más finos. */
      opacity: {
        7: "0.07",
        12: "0.12",
        18: "0.18",
        22: "0.22",
      },

      fontFamily: {
        display: ["var(--font-display)", "Cormorant Garamond", "Georgia", "serif"],
        body: ["var(--font-body)", "Inter", "sans-serif"],
        sans: ["var(--font-body)", "Inter", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"],
      },

      /* ---- Bordes neón + elevación de elementos flotantes ---- */
      boxShadow: {
        "glow-accent":
          "0 0 0 1px rgba(195,162,90,0.40), 0 0 24px -6px rgba(195,162,90,0.45)",
        "glow-cyan":
          "0 0 0 1px rgba(195,162,90,0.40), 0 0 24px -6px rgba(195,162,90,0.40)",
        "glow-info":
          "0 0 0 1px rgba(143,180,220,0.40), 0 0 28px -8px rgba(143,180,220,0.45)",
        "glow-ok":
          "0 0 0 1px rgba(108,196,154,0.40), 0 0 28px -8px rgba(108,196,154,0.45)",
        "glow-warn":
          "0 0 0 1px rgba(238,154,91,0.40), 0 0 28px -8px rgba(238,154,91,0.45)",
        "glow-urgent":
          "0 0 0 1px rgba(240,119,107,0.45), 0 0 32px -8px rgba(240,119,107,0.55)",
        card: "0 1px 2px rgba(0,0,0,0.40), 0 8px 24px -14px rgba(0,0,0,0.65)",
        float:
          "0 12px 44px -14px rgba(0,0,0,0.80), 0 0 0 1px rgba(255,255,255,0.05)",
        "inner-top": "inset 0 1px 0 0 rgba(255,255,255,0.06)",
      },

      backgroundImage: {
        "sheen-accent":
          "linear-gradient(135deg, rgba(195,162,90,0.14) 0%, rgba(195,162,90,0) 55%)",
        "sheen-top":
          "linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0) 60%)",
        "grid-faint":
          "linear-gradient(rgba(241,239,234,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(241,239,234,0.05) 1px, transparent 1px)",
      },

      backgroundSize: {
        grid: "32px 32px",
      },

      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.375rem",
      },

      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-down": {
          from: { opacity: "0", transform: "translateY(-8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.45" },
        },
        /* Entrada de pantalla: breve, para orientar sin hacer esperar */
        pantalla: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "none" },
        },
        "hoja-derecha": {
          from: { opacity: "0", transform: "translateX(32px)" },
          to: { opacity: "1", transform: "none" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },

      animation: {
        "fade-in": "fade-in 200ms ease-out both",
        "slide-down": "slide-down 220ms cubic-bezier(0.16,1,0.3,1) both",
        "slide-up": "slide-up 220ms cubic-bezier(0.16,1,0.3,1) both",
        pantalla: "pantalla 320ms cubic-bezier(0.16,1,0.3,1) backwards",
        "hoja-derecha": "hoja-derecha 280ms cubic-bezier(0.16,1,0.3,1) both",
        "pulse-glow": "pulse-glow 2.4s ease-in-out infinite",
        shimmer: "shimmer 1.6s infinite",
      },
    },
  },
  plugins: [],
};
export default config;
