import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base relativa: funciona en Vercel, Netlify o GitHub Pages sin cambiar nada
export default defineConfig({
  plugins: [react()],
  base: "./",
});
