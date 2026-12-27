// Utilidades de fechas sin dependencias. Las fechas se manejan como "YYYY-MM-DD" en hora local.

const pad = (n: number) => String(n).padStart(2, "0");

export const aISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const desdeISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const hoyISO = (ahora = new Date()) => aISO(ahora);

export const sumarDias = (iso: string, dias: number) => {
  const d = desdeISO(iso);
  d.setDate(d.getDate() + dias);
  return aISO(d);
};

export const diaSemana = (iso: string) => desdeISO(iso).getDay();

/** "HH:MM" → minutos desde las 00:00 */
export const aMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** minutos → "HH:MM" */
export const aHHMM = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const nombreDia = (iso: string) => DIAS[diaSemana(iso)];
export const nombreDiaCorto = (iso: string) => DIAS_CORTOS[diaSemana(iso)];
export const nombreDiaN = (n: number) => DIAS[n];
export const mesCorto = (iso: string) => MESES_CORTOS[desdeISO(iso).getMonth()];

/** "martes 15 de diciembre" */
export const fechaLarga = (iso: string) => {
  const d = desdeISO(iso);
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
};

/** "15/12" */
export const fechaCorta = (iso: string) => {
  const d = desdeISO(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

export const minutosAhora = (ahora = new Date()) => ahora.getHours() * 60 + ahora.getMinutes();

export const precio = (n: number) => (n > 0 ? "$" + n.toLocaleString("es-AR") : "Consultar");

/** 45 → "45 min", 90 → "1 h 30", 180 → "3 h" */
export const duracionTexto = (min: number) => {
  if (min <= 0) return "";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m}` : `${h} h`;
};

/** Lunes de la semana de la fecha dada */
export const inicioSemana = (iso: string) => {
  const dow = diaSemana(iso);
  return sumarDias(iso, dow === 0 ? -6 : 1 - dow);
};
