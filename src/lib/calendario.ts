import type { Turno } from "./tipos";
import { NEGOCIO, profesionalPorId, servicioPorId } from "./config";
import { fechaLarga } from "./fechas";

const compacto = (fecha: string, hora: string) => fecha.replace(/-/g, "") + "T" + hora.replace(":", "") + "00";

const titulo = (t: Turno) => `${servicioPorId(t.servicioId)?.nombre} en ${NEGOCIO.prefijo} ${NEGOCIO.nombre}`;
const detalle = (t: Turno) => `Te atiende ${profesionalPorId(t.profesionalId)?.nombre}. Código de reserva: ${t.codigo}.`;

/** Link para agregar el turno a Google Calendar (horario de Buenos Aires). */
export const linkGoogleCalendar = (t: Turno) =>
  "https://calendar.google.com/calendar/render?action=TEMPLATE" +
  `&text=${encodeURIComponent(titulo(t))}` +
  `&dates=${compacto(t.fecha, t.inicio)}/${compacto(t.fecha, t.fin)}` +
  `&ctz=America/Argentina/Buenos_Aires` +
  `&details=${encodeURIComponent(detalle(t))}` +
  `&location=${encodeURIComponent(NEGOCIO.direccion)}`;

/** Descarga un archivo .ics (Apple Calendar, Outlook…) con un recordatorio 2 horas antes. */
export function descargarICS(t: Turno) {
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clau&Juli//Turnos//ES", "BEGIN:VEVENT",
    `UID:${t.id}@claujuli`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;TZID=America/Argentina/Buenos_Aires:${compacto(t.fecha, t.inicio)}`,
    `DTEND;TZID=America/Argentina/Buenos_Aires:${compacto(t.fecha, t.fin)}`,
    `SUMMARY:${titulo(t)}`, `DESCRIPTION:${detalle(t)}`, `LOCATION:${NEGOCIO.direccion}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Recordatorio de turno", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `turno-${t.codigo}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Texto para compartir el turno por WhatsApp. */
export const linkWhatsApp = (t: Turno, numero = "") =>
  `https://wa.me/${numero}?text=${encodeURIComponent(
    `Turno en ${NEGOCIO.prefijo} ${NEGOCIO.nombre}: ${servicioPorId(t.servicioId)?.nombre}, ${fechaLarga(t.fecha)} a las ${t.inicio} h. Código ${t.codigo}.`
  )}`;
