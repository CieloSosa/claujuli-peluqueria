import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import LimiteError from "./components/LimiteError";
import "./estilos.css";

// HashRouter: GitHub Pages no sabe redirigir rutas como /reservar, así que usamos /#/reservar.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <LimiteError><App /></LimiteError>
    </HashRouter>
  </StrictMode>
);

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      // Busca versiones nuevas al volver a la app y cada 15 minutos
      const buscar = () => reg.update().catch(() => undefined);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") buscar(); });
      setInterval(buscar, 15 * 60 * 1000);
    }).catch(() => undefined);
  });
  // Si ya había una versión andando y llega una nueva, se recarga sola (sin pisar lo que se esté escribiendo)
  const habiaControlador = !!navigator.serviceWorker.controller;
  let recargado = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!habiaControlador || recargado) return;
    recargado = true;
    const recargar = () => location.reload();
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
      const b = document.createElement("button");
      b.className = "btn btn-primario aviso-actualizar";
      b.textContent = "Hay una versión nueva · Tocá para actualizar";
      b.onclick = recargar;
      document.body.appendChild(b);
    } else recargar();
  });
}
