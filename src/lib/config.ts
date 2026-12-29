/**
 * Configuración editable del negocio (datos, servicios, equipo, fotos, avisos).
 * Fuente de verdad: tabla `config` de Supabase (la lee cualquiera, solo un admin la escribe).
 * localStorage funciona como caché para que el sitio abra al instante y como respaldo sin conexión.
 *
 * NEGOCIO, SERVICIOS, PROFESIONALES y RESEÑAS son "live bindings": se reasignan cuando cambia la
 * config. Los componentes llaman a `useConfig()` una vez para volver a renderizar al cambiar.
 */
import { useSyncExternalStore } from "react";
import { CONFIG_INICIAL } from "../data/negocio";
import type { Config, Negocio, Profesional, Resena, Servicio } from "./tipos";
import { supabase } from "./supabase";

const CLAVE = "claujuli:config:v1";

function leer(): Config {
  try {
    const raw = localStorage.getItem(CLAVE);
    if (raw) {
      const g = JSON.parse(raw) as Partial<Config>;
      return {
        ...CONFIG_INICIAL, ...g,
        negocio: { ...CONFIG_INICIAL.negocio, ...g.negocio, fotos: { ...CONFIG_INICIAL.negocio.fotos, ...g.negocio?.fotos } },
        avisos: { ...CONFIG_INICIAL.avisos, ...g.avisos },
      };
    }
  } catch { /* config corrupta: se vuelve a los valores iniciales */ }
  return CONFIG_INICIAL;
}

const sinPrivados = (c: Config): Config => ({ ...c, avisos: { ...c.avisos, emailDestino: "", webhookUrl: "" } });

function escribir(c: Config) {
  try { localStorage.setItem(CLAVE, JSON.stringify(c)); }
  catch { alert("No se pudo guardar: el navegador se quedó sin espacio (probablemente por las fotos). Probá con fotos más chicas."); }
}

let config: Config = leer();
export let NEGOCIO: Negocio = config.negocio;
export let SERVICIOS: Servicio[] = config.servicios;
export let PROFESIONALES: Profesional[] = config.profesionales;
export let RESEÑAS: Resena[] = config.resenas;

const oyentes = new Set<() => void>();
const aplicar = () => {
  NEGOCIO = config.negocio; SERVICIOS = config.servicios; PROFESIONALES = config.profesionales; RESEÑAS = config.resenas;
  oyentes.forEach((f) => f());
};

export const getConfig = () => config;
/* ---- Sincronización con la nube ---- */
let modoAdmin = false;
let temporizador: ReturnType<typeof setTimeout> | undefined;
export const estadoNube = { error: "" };

async function subirConfig() {
  if (!supabase || !modoAdmin) return;
  const { error } = await supabase.from("config").upsert({ id: 1, data: sinPrivados(config), actualizado: new Date().toISOString() });
  estadoNube.error = error ? error.message : "";
  oyentes.forEach((f) => f());
}

/** Trae la config publicada. Si todavía no hay ninguna y quien entra es admin, publica la actual. */
export async function cargarConfigRemota() {
  if (!supabase) return;
  const { data } = await supabase.from("config").select("data").eq("id", 1).maybeSingle();
  const d = data?.data as Partial<Config> | undefined;
  if (d && d.negocio && d.servicios) {
    config = {
      ...CONFIG_INICIAL, ...d,
      negocio: { ...CONFIG_INICIAL.negocio, ...d.negocio, fotos: { ...CONFIG_INICIAL.negocio.fotos, ...d.negocio.fotos } },
      avisos: { ...CONFIG_INICIAL.avisos, ...d.avisos },
    } as Config;
    escribir(config); aplicar();
  } else if (modoAdmin) await subirConfig();
}

/** Lo llama el panel al confirmar que la sesión es de un admin. */
export function setModoAdmin(v: boolean) {
  if (modoAdmin === v) return;
  modoAdmin = v;
  if (v) void cargarConfigRemota();
}

export function guardarConfig(parcial: Partial<Config>) {
  config = { ...config, ...parcial };
  escribir(config);
  aplicar();
  clearTimeout(temporizador);
  temporizador = setTimeout(subirConfig, 600);
}
export function restaurarConfig() { guardarConfig(CONFIG_INICIAL); }

if (typeof window !== "undefined" && supabase) {
  void cargarConfigRemota();
  const refrescar = () => { if (!modoAdmin) void cargarConfigRemota(); };
  window.addEventListener("focus", refrescar);
  setInterval(refrescar, 60_000);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === CLAVE) { config = leer(); aplicar(); } });
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => oyentes.delete(f); };
/** Suscribe el componente a cambios de la config y devuelve la config completa. */
export const useConfig = () => useSyncExternalStore(suscribir, getConfig);

/** Servicios visibles al público (activos). */
export const serviciosActivos = () => SERVICIOS.filter((s) => s.activo);
/** Profesionales que aparecen en la sección Equipo. */
export const profesionalesVisibles = () => PROFESIONALES.filter((p) => p.visible !== false);
/** Profesionales que se pueden elegir al reservar online. */
export const profesionalesReservables = () => PROFESIONALES.filter((p) => p.reservable !== false);
export const servicioPorId = (id: string) => SERVICIOS.find((s) => s.id === id);
export const profesionalPorId = (id: string) => PROFESIONALES.find((p) => p.id === id);

/** Redimensiona una foto elegida y la devuelve como data URL (JPEG), para no llenar el almacenamiento. */
export async function fotoADataURL(archivo: File, ancho = 1400): Promise<string> {
  // Se lee con createImageBitmap o FileReader (data:), porque la política de seguridad del sitio no permite imágenes blob:
  let origen: ImageBitmap | HTMLImageElement;
  try {
    origen = await createImageBitmap(archivo);
  } catch {
    const data = await new Promise<string>((ok, mal) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => mal(new Error("No se pudo leer el archivo"));
      r.readAsDataURL(archivo);
    });
    origen = await new Promise<HTMLImageElement>((ok, mal) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => mal(new Error("No se pudo leer la imagen. Probá con otra foto (formato JPG o PNG)."));
      img.src = data;
    });
  }
  const w = origen.width, h = origen.height;
  const k = Math.min(1, ancho / w);
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(origen, 0, 0, c.width, c.height);
  if ("close" in origen) origen.close();
  return c.toDataURL("image/jpeg", 0.8);
}

/** Sube una foto a Supabase Storage (bucket público "fotos") y devuelve su URL. Sin nube, devuelve data URL. */
export async function subirFoto(archivo: File, ancho = 1400): Promise<string> {
  const dataUrl = await fotoADataURL(archivo, ancho);
  if (!supabase) return dataUrl;
  // No se usa fetch(data:…) porque la política de seguridad del sitio lo bloquea ("Failed to fetch")
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "image/jpeg" });
  const ruta = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from("fotos").upload(ruta, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return supabase.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
}

/** Lo que se cobra por Mercado Pago para que a Claudia le lleguen los $monto limpios: monto / (1 − comisión). */
export function cobroMP(monto: number, recargoPct?: number): number {
  const r = Number(recargoPct) || 0;
  return r > 0 && r < 50 ? Math.ceil(monto / (1 - r / 100)) : monto;
}
