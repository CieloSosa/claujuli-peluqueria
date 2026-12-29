/**
 * Turnos y bloqueos. Con Supabase configurado, la base es la fuente de verdad:
 *  - público: ve solo horarios ocupados (sin datos de clientes) y reserva con la función `reservar_turno`;
 *  - admin: ve y edita todo (políticas RLS por mail en la tabla `admins`).
 * Sin Supabase (variables vacías) funciona con localStorage, útil para desarrollar.
 */
import { useSyncExternalStore } from "react";
import type { Bloqueo, Cliente, EstadoTurno, Turno } from "./tipos";
import { PROFESIONALES, SERVICIOS, NEGOCIO, servicioPorId, profesionalPorId } from "./config";
import { duracionEfectiva, estaLibre, finDe, horariosLibres, type Contexto } from "./disponibilidad";
import { aHHMM, hoyISO, minutosAhora, sumarDias } from "./fechas";
import { supabase } from "./supabase";

const CLAVE = "claujuli:turnos:v1";

// Clientes ficticios para los datos de ejemplo (solo en modo local)
const NOMBRES = ["Camila Rodríguez", "Sofía Fernández", "Martina López", "Lucía Gómez", "Valentina Díaz", "Agustina Pérez", "Florencia Romero",
  "Micaela Sosa", "Julieta Torres", "Carolina Ruiz", "Paula Álvarez", "Rocío Medina", "Tomás Herrera", "Matías Castro", "Nicolás Suárez",
  "Federico Molina", "Juan Ortiz", "Ignacio Silva", "Lautaro Rojas", "Bruno Acosta"];

interface Datos { turnos: Turno[]; bloqueos: Bloqueo[] }

let datos: Datos;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

function cargar(): Datos {
  if (supabase) return { turnos: [], bloqueos: [] };
  try { const raw = localStorage.getItem(CLAVE); if (raw) return JSON.parse(raw) as Datos; } catch { /* se regenera */ }
  return { turnos: [], bloqueos: [] };
}
function guardar(nuevos: Datos) {
  datos = nuevos;
  if (!supabase) localStorage.setItem(CLAVE, JSON.stringify(datos));
  avisar();
}
if (typeof window !== "undefined" && !supabase) {
  window.addEventListener("storage", (e) => { if (e.key === CLAVE && e.newValue) { datos = JSON.parse(e.newValue); avisar(); } });
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => oyentes.delete(f); };
export const useDatos = () => useSyncExternalStore(suscribir, () => datos);

export const contexto = (d: Datos = datos): Contexto => ({
  turnos: d.turnos, bloqueos: d.bloqueos, hoy: hoyISO(), minutosAhora: minutosAhora(), anticipacion: NEGOCIO.anticipacionMin,
});

const id = () => Math.random().toString(36).slice(2, 10);
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => "CJ-" + Array.from({ length: 4 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join("");
export const normalizarTel = (t: string) => t.replace(/\D/g, "").replace(/^(54)?9?/, "").slice(-10);

export class ErrorReserva extends Error {}

/* ---------------- Nube ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const aTurno = (r: any): Turno => ({
  id: r.id, codigo: r.codigo ?? "", servicioId: r.servicio_id ?? "", profesionalId: r.profesional_id, fecha: r.fecha, inicio: r.inicio, fin: r.fin,
  cliente: r.cliente ?? { nombre: "", telefono: "" }, estado: r.estado, origen: r.origen ?? "web", creadoEn: r.creado_en ?? "",
  senaPagada: r.pago?.aprobado_en ? Number(r.pago.monto) : undefined,
  metodoPago: r.pago?.metodo === "transferencia" ? "transferencia" : undefined,
  comprobante: r.pago?.comprobante ?? undefined,
  wspEnviado: !!r.pago?.wsp_enviado_en,
  expiraEn: r.expira_en ?? undefined,
});

const vencido = (r: { estado: string; expira_en?: string | null }) => r.estado === "pendiente_pago" && !!r.expira_en && new Date(r.expira_en) < new Date();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const aBloqueo = (r: any): Bloqueo => ({ id: r.id, profesionalId: r.profesional_id, fecha: r.fecha, inicio: r.inicio, fin: r.fin, motivo: r.motivo });

let esAdmin = false;
let cargando: Promise<void> | null = null;
export const estadoDatos = { error: "", cargado: false };

export function refrescarDatos(): Promise<void> {
  if (!supabase) return Promise.resolve();
  if (cargando) return cargando;
  const sb = supabase;
  cargando = (async () => {
    try {
      const hoy = hoyISO();
      let turnos: Turno[] = [];
      if (esAdmin) {
        for (let desde = 0; ; desde += 1000) {
          const { data, error } = await sb.from("turnos").select("*").order("fecha").range(desde, desde + 999);
          if (error) throw error;
          turnos = turnos.concat((data ?? []).filter((r) => !vencido(r)).map(aTurno));
          if (!data || data.length < 1000) break;
        }
      } else {
        const { data, error } = await sb.rpc("ocupados", { desde: hoy, hasta: sumarDias(hoy, 120) });
        if (error) throw error;
        turnos = (data ?? []).map(aTurno);
      }
      const { data: b, error: eb } = await sb.from("bloqueos").select("*");
      if (eb) throw eb;
      datos = { turnos, bloqueos: (b ?? []).map(aBloqueo) };
      estadoDatos.cargado = true;
      estadoDatos.error = "";
      avisar();
    } catch (e) {
      estadoDatos.error = e instanceof Error ? e.message : "No se pudieron cargar los datos.";
      avisar();
    } finally { cargando = null; }
  })();
  return cargando;
}

/** El panel avisa si la sesión es de admin: cambia qué datos se traen. */
export function setDatosAdmin(v: boolean) {
  if (esAdmin === v) return;
  esAdmin = v;
  if (!v) { datos = { turnos: [], bloqueos: [] }; estadoDatos.cargado = false; }
  void refrescarDatos();
}

if (typeof window !== "undefined" && supabase) {
  const f = () => { if (document.visibilityState !== "hidden") void refrescarDatos(); };
  window.addEventListener("focus", f);
  window.addEventListener("online", f);
  window.addEventListener("pageshow", f);
  document.addEventListener("visibilitychange", f); // al volver a la app (por ejemplo desde una notificación) se actualiza al instante
  setInterval(f, 30_000);
  // Cuando llega un aviso push con la app abierta, el service worker le avisa a la página para que se actualice ya
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.tipo === "push") void refrescarDatos(); });
}

/* ---------------- Operaciones ---------------- */
export async function reservar(p: { servicioId: string; profesionalId: string; fecha: string; inicio: string; cliente: Cliente; origen?: "web" | "local" }): Promise<Turno> {
  const servicio = servicioPorId(p.servicioId), prof = profesionalPorId(p.profesionalId);
  if (!servicio || !prof) throw new ErrorReserva("Servicio o profesional inválido.");
  const ctx = contexto();
  // Validación rápida en el navegador; la definitiva la hace la base (evita dobles reservas).
  if (!estaLibre(p.fecha, p.inicio, servicio, prof, p.origen === "local" ? { ...ctx, anticipacion: 0 } : ctx))
    throw new ErrorReserva("Ese horario se acaba de ocupar. Elegí otro, por favor.");
  const fin = finDe(p.inicio, duracionEfectiva(servicio));
  const cliente = { ...p.cliente, nombre: p.cliente.nombre.trim() };

  if (supabase) {
    const { data, error } = await supabase.rpc("reservar_turno", {
      p: { servicio_id: servicio.id, profesional_id: prof.id, fecha: p.fecha, inicio: p.inicio, fin, cliente, origen: p.origen ?? "web" },
    });
    if (error) { void refrescarDatos(); throw new ErrorReserva(error.message); }
    const turno = aTurno(data);
    guardar({ ...datos, turnos: [...datos.turnos.filter((t) => t.id !== turno.id), esAdmin ? turno : { ...turno, cliente: { nombre: "", telefono: "" } }] });
    return turno;
  }
  const turno: Turno = {
    id: id(), codigo: nuevoCodigo(), servicioId: servicio.id, profesionalId: prof.id, fecha: p.fecha, inicio: p.inicio, fin, cliente,
    estado: "confirmado", origen: p.origen ?? "web", creadoEn: new Date().toISOString(),
  };
  guardar({ ...datos, turnos: [...datos.turnos, turno] });
  return turno;
}

export function cambiarEstado(turnoId: string, estado: EstadoTurno) {
  const antes = datos;
  guardar({ ...datos, turnos: datos.turnos.map((t) => (t.id === turnoId ? { ...t, estado } : t)) });
  if (!supabase) return;
  void supabase.from("turnos").update({ estado }).eq("id", turnoId).then(({ error }) => {
    if (error) { guardar(antes); alert("No se pudo guardar el cambio: " + error.message); }
  });
}
export const cancelarTurno = (turnoId: string) => cambiarEstado(turnoId, "cancelado");

/** Busca turnos futuros por código de reserva o por teléfono. */
export async function buscarTurnos(consulta: string): Promise<Turno[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc("buscar_turnos_cliente", { q: consulta });
    if (error) throw new Error(error.message);
    return (data ?? []).filter((r: { estado: string }) => r.estado !== "pendiente_pago").map(aTurno);
  }
  const q = consulta.trim().toUpperCase();
  const tel = normalizarTel(consulta);
  const hoy = hoyISO();
  return datos.turnos
    .filter((t) => t.fecha >= hoy && (t.codigo === q || (tel.length >= 8 && normalizarTel(t.cliente.telefono) === tel)))
    .sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio));
}

/** Cancelación hecha por la clienta desde "Mis turnos". */
export async function cancelarComoCliente(codigo: string, turnoId: string) {
  if (supabase) {
    const { data, error } = await supabase.rpc("cancelar_turno_cliente", { p_codigo: codigo });
    if (error) throw new Error(error.message);
    if (typeof data === "string" && data) throw new Error(data);
    void refrescarDatos();
    return;
  }
  cambiarEstado(turnoId, "cancelado");
}

export function bloquear(b: Omit<Bloqueo, "id">) {
  if (!supabase) return guardar({ ...datos, bloqueos: [...datos.bloqueos, { ...b, id: id() }] });
  void supabase.from("bloqueos").insert({ profesional_id: b.profesionalId, fecha: b.fecha, inicio: b.inicio, fin: b.fin, motivo: b.motivo }).select().single()
    .then(({ data, error }) => {
      if (error) return alert("No se pudo bloquear: " + error.message);
      guardar({ ...datos, bloqueos: [...datos.bloqueos, aBloqueo(data)] });
    });
}
export function quitarBloqueo(bloqueoId: string) {
  const antes = datos;
  guardar({ ...datos, bloqueos: datos.bloqueos.filter((b) => b.id !== bloqueoId) });
  if (!supabase) return;
  void supabase.from("bloqueos").delete().eq("id", bloqueoId).then(({ error }) => { if (error) { guardar(antes); alert("No se pudo quitar: " + error.message); } });
}

/** Solo modo local: datos de ejemplo y borrado total. */
export const cargarEjemplos = () => { if (!supabase) guardar(generarDemo()); };
export const borrarTodo = () => { if (!supabase) guardar({ turnos: [], bloqueos: [] }); };

/* ------------------------------------------------------------------ */
/* Datos de ejemplo: turnos de las últimas 4 semanas y las próximas 2. */
/* ------------------------------------------------------------------ */



function generarDemo(): Datos {
  let semilla = 20261210;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const clientes = NOMBRES.map((nombre, i) => ({
    nombre, telefono: `11 ${String(4000 + i * 173).padStart(4, "0")}-${String(1000 + i * 391).slice(-4)}`,
    email: nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(" ", ".") + "@mail.com",
  }));
  const hoy = hoyISO();
  const d: Datos = { turnos: [], bloqueos: [] };
  for (let dia = -28; dia <= 14; dia++) {
    const fecha = sumarDias(hoy, dia);
    for (const prof of PROFESIONALES) {
      const servicios = SERVICIOS.filter((s) => s.activo && s.profesionales.includes(prof.id));
      const ocupacion = dia < 0 ? 0.75 : dia <= 2 ? 0.65 : 0.35; // más lleno cerca de hoy, menos a futuro
      for (let intento = 0; intento < 14; intento++) {
        if (azar() > ocupacion) continue;
        const servicio = servicios[Math.floor(azar() * servicios.length)];
        // Hoy y días pasados se completan en todo el horario (lo ya transcurrido queda como atendido).
        const ctx: Contexto = { turnos: d.turnos, bloqueos: d.bloqueos, hoy: dia <= 0 ? fecha : hoy, minutosAhora: 0, paso: 30 };
        const libres = horariosLibres(fecha, servicio, prof, ctx);
        if (!libres.length) break;
        const inicio = libres[Math.floor(azar() * libres.length)];
        const cliente = clientes[Math.floor(azar() * clientes.length)];
        const r = azar();
        const estado: EstadoTurno = dia < 0 || (dia === 0 && inicio < aHHMM(minutosAhora())) ? (r < 0.86 ? "atendido" : r < 0.94 ? "ausente" : "cancelado") : r < 0.95 ? "confirmado" : "cancelado";
        d.turnos.push({
          id: id(), codigo: nuevoCodigo(), servicioId: servicio.id, profesionalId: prof.id, fecha, inicio, fin: finDe(inicio, duracionEfectiva(servicio)),
          cliente, estado, origen: azar() < 0.7 ? "web" : "local", creadoEn: new Date().toISOString(),
        });
      }
    }
  }
  return d;
}



datos = cargar();
if (supabase) void refrescarDatos();

/** Abre el pago de la seña: devuelve el link de Mercado Pago. */
export async function iniciarPago(turnoId: string): Promise<string> {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!base) throw new ErrorReserva("Los pagos no están disponibles.");
  const volver = window.location.origin + window.location.pathname;
  const r = await fetch(`${base}/functions/v1/pago`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "crear", turno_id: turnoId, volver }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) throw new ErrorReserva(d.error ?? "No pudimos abrir Mercado Pago. Probá de nuevo.");
  return d.url as string;
}

export interface EstadoPublico { comprobante?: boolean; metodo?: string; expira_en?: string; id: string; codigo: string; servicio_id: string; profesional_id: string; fecha: string; inicio: string; fin: string; nombre: string; estado: string; monto?: string }
export async function estadoTurno(id: string): Promise<EstadoPublico | null> {
  if (!supabase) return null;
  const { data } = await supabase.rpc("estado_turno", { p_id: id });
  return (data as EstadoPublico) ?? null;
}

/** La clienta elige pagar la seña por transferencia: el horario se guarda 60 minutos y se avisa a la peluquería. */
export async function elegirTransferencia(turnoId: string): Promise<void> {
  if (!supabase) throw new ErrorReserva("No disponible.");
  const { error } = await supabase.rpc("elegir_transferencia", { p_id: turnoId });
  if (error) throw new ErrorReserva(error.message);
}

/** La clienta tocó "Enviar comprobante por WhatsApp": se le avisa a la peluquería (una sola vez por turno). */
export function avisarComprobante(turnoId: string) {
  if (!supabase) return;
  void supabase.rpc("avisar_comprobante", { p_id: turnoId }).then(() => undefined, () => undefined);
}

/** La peluquería confirma que llegó la transferencia de la seña. */
export function confirmarSenaRecibida(turnoId: string, monto: number) {
  if (!supabase) return;
  guardar({ ...datos, turnos: datos.turnos.map((t) => (t.id === turnoId ? { ...t, estado: "confirmado", senaPagada: monto } : t)) });
  void supabase.from("turnos").update({ estado: "confirmado", expira_en: null, pago: { metodo: "transferencia", monto, aprobado_en: new Date().toISOString() } }).eq("id", turnoId)
    .then(({ error }) => { if (error) { estadoDatos.error = "No se pudo confirmar: " + error.message; void refrescarDatos(); } });
}

/** La seña no llegó: se borra la reserva sin pagar y el horario queda libre de inmediato. */
export function senaNoLlego(turnoId: string) {
  if (!supabase) return;
  guardar({ ...datos, turnos: datos.turnos.filter((t) => t.id !== turnoId) });
  void supabase.rpc("rechazar_sena", { p_id: turnoId })
    .then(({ error }) => { if (error) estadoDatos.error = "No se pudo quitar la reserva: " + error.message; void refrescarDatos(); });
}

/** La clienta sube la foto o el PDF del comprobante de la transferencia. */
export async function subirComprobante(turnoId: string, archivo: File): Promise<void> {
  if (!supabase) throw new ErrorReserva("No disponible.");
  if (archivo.size > 6 * 1024 * 1024) throw new ErrorReserva("El archivo es muy pesado (máximo 6 MB).");
  const ext = archivo.type === "application/pdf" ? "pdf" : archivo.type === "image/png" ? "png" : archivo.type === "image/webp" ? "webp" : "jpg";
  if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(archivo.type)) throw new ErrorReserva("Subí una foto (JPG, PNG) o un PDF.");
  const ruta = `${turnoId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("comprobantes").upload(ruta, archivo, { contentType: archivo.type });
  if (error) throw new ErrorReserva("No se pudo subir el archivo. Probá de nuevo.");
  const { error: e2 } = await supabase.rpc("registrar_comprobante", { p_id: turnoId, p_path: ruta });
  if (e2) throw new ErrorReserva(e2.message);
}

/** Link temporal (5 min) para ver un comprobante: solo la peluquería. */
export async function linkComprobante(ruta: string): Promise<string | null> {
  const { data } = (await supabase?.storage.from("comprobantes").createSignedUrl(ruta, 300)) ?? { data: null };
  return data?.signedUrl ?? null;
}
