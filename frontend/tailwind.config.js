/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
      colors: {
        brand: { 50: "#effaf8", 100: "#d7f2ee", 200: "#afe4dc", 300: "#7ccec4", 400: "#4bb2a8", 500: "#2f968d", 600: "#237872", 700: "#1f615d", 800: "#1c4e4b", 900: "#1a4240", 950: "#0a2726" },
      },
      boxShadow: { soft: "0 1px 2px rgba(28,25,23,.04), 0 4px 16px rgba(28,25,23,.05)" },
    },
  },
  plugins: [],
};
