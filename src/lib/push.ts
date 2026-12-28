import { supabase } from "./supabase";

/** Avisos en el celular (notificaciones push) para la peluquería. */
export type EstadoPush = "no-soportado" | "falta-instalar" | "bloqueado" | "apagado" | "activo";

const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

const base64ABytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export async function estadoPush(): Promise<EstadoPush> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return esIphone() && !instalada() ? "falta-instalar" : "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "activo" : "apagado";
  } catch { return "apagado"; }
}

/** El servicio de Google a veces tarda o falla la primera vez: se reintenta y, si no hay caso, se explica qué revisar. */
async function suscribir(reg: ServiceWorkerRegistration, publica: string) {
  let ultimo: unknown;
  for (let i = 0; i < 3; i++) {
    try { return await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ABytes(publica) }); }
    catch (e) {
      ultimo = e;
      if (e instanceof DOMException && e.name === "InvalidStateError") { await (await reg.pushManager.getSubscription())?.unsubscribe(); }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const detalle = ultimo instanceof Error ? ultimo.message : "";
  throw new Error(/push service error|AbortError/i.test(detalle) || (ultimo instanceof DOMException && ultimo.name === "AbortError")
    ? "El celular no pudo conectarse al servicio de notificaciones de Google. Probá con datos móviles en lugar de WiFi, actualizá Chrome y Google Play Services, y revisá que Chrome no tenga restringida la batería ni los datos en segundo plano."
    : "No se pudieron activar los avisos: " + detalle);
}

export async function activarPush(): Promise<void> {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!supabase || !base || !clave) throw new Error("Falta conectar la base de datos.");
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") throw new Error("No diste permiso para las notificaciones.");
  const r = await fetch(`${base}/functions/v1/push`, { method: "POST", headers: { "Content-Type": "application/json", apikey: clave }, body: JSON.stringify({ accion: "clave" }) });
  const { publica } = await r.json();
  if (!publica) throw new Error("No se pudo preparar los avisos.");
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await suscribir(reg, publica));
  const j = sub.toJSON();
  const { error } = await supabase.from("push_suscripciones").upsert({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
  if (error) throw new Error("No se pudo guardar el aviso: " + error.message);
}

export async function desactivarPush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase?.from("push_suscripciones").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
