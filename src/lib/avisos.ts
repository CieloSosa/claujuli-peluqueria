/**
 * Aviso de turno nuevo al Gmail: lo manda la base de datos (trigger + webhook de Google Apps Script),
 * no el navegador, así no depende de que la clienta cierre la pestaña. Acá queda el respaldo por WhatsApp.
 */
import { NEGOCIO, profesionalPorId, servicioPorId } from "./config";
import { fechaLarga } from "./fechas";
import type { Turno } from "./tipos";

export const resumenTurno = (t: Turno) => {
  const s = servicioPorId(t.servicioId), p = profesionalPorId(t.profesionalId);
  return `${s?.nombre ?? "Servicio"} con ${p?.nombre ?? "—"} · ${fechaLarga(t.fecha)} ${t.inicio} h · ${t.cliente.nombre} (${t.cliente.telefono})`;
};

/** WhatsApp al local con los datos del turno, para que la clienta avise con un toque. */
export const linkAvisoWhatsApp = (t: Turno) =>
  `https://wa.me/${NEGOCIO.whatsapp}?text=${encodeURIComponent(`Hola! Reservé un turno por la web: ${resumenTurno(t)}. Código ${t.codigo}.`)}`;
