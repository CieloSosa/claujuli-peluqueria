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
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ABytes(publica) }));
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
