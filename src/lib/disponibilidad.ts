import type { Bloqueo, Profesional, Servicio, Turno } from "./tipos";
import { aHHMM, aMin, diaSemana } from "./fechas";

export interface Contexto {
  turnos: Turno[];
  bloqueos: Bloqueo[];
  /** Fecha de hoy (YYYY-MM-DD) y minutos actuales: los horarios de hoy que ya pasaron no se ofrecen. */
  hoy: string;
  minutosAhora: number;
  /** Anticipación mínima en minutos para turnos de hoy. */
  anticipacion?: number;
  /** Cada cuántos minutos se ofrece un horario. */
  paso?: number;
}

type Rango = [number, number];

const seSuperponen = (a: Rango, b: Rango) => a[0] < b[1] && b[0] < a[1];

/** Rangos ocupados de un profesional en una fecha (turnos no cancelados + bloqueos). */
export function ocupados(profesionalId: string, fecha: string, ctx: Pick<Contexto, "turnos" | "bloqueos">, ignorarTurnoId?: string): Rango[] {
  const t = ctx.turnos
    .filter((x) => x.profesionalId === profesionalId && x.fecha === fecha && x.estado !== "cancelado" && x.id !== ignorarTurnoId)
    .map((x): Rango => [aMin(x.inicio), aMin(x.fin)]);
  const b = ctx.bloqueos
    .filter((x) => x.profesionalId === profesionalId && x.fecha === fecha)
    .map((x): Rango => [aMin(x.inicio), aMin(x.fin)]);
  return [...t, ...b];
}

/** Horarios de inicio disponibles para un servicio con un profesional en una fecha. */
export function horariosLibres(fecha: string, servicio: Servicio, profesional: Profesional, ctx: Contexto): string[] {
  if (!servicio.profesionales.includes(profesional.id)) return [];
  if (fecha < ctx.hoy) return [];
  const franjas = profesional.horario[diaSemana(fecha)] ?? [];
  const paso = ctx.paso ?? 15;
  const minimo = fecha === ctx.hoy ? ctx.minutosAhora + (ctx.anticipacion ?? 0) : -1;
  const ocup = ocupados(profesional.id, fecha, ctx);
  const libres: string[] = [];
  for (const [desde, hasta] of franjas) {
    const fin = aMin(hasta);
    for (let s = aMin(desde); s + duracionEfectiva(servicio) <= fin; s += paso) {
      if (s < minimo) continue;
      const rango: Rango = [s, s + duracionEfectiva(servicio)];
      if (!ocup.some((o) => seSuperponen(o, rango))) libres.push(aHHMM(s));
    }
  }
  return libres;
}

/**
 * Horarios cuando el cliente elige "cualquier profesional": para cada horario devuelve
 * quién lo atendería, eligiendo a quien tenga menos turnos ese día (reparte el trabajo).
 */
export function horariosCualquiera(fecha: string, servicio: Servicio, profesionales: Profesional[], ctx: Contexto): { hora: string; profesionalId: string }[] {
  const aptos = profesionales.filter((p) => servicio.profesionales.includes(p.id));
  const carga = (id: string) => ctx.turnos.filter((t) => t.profesionalId === id && t.fecha === fecha && t.estado !== "cancelado").length;
  const porHora = new Map<string, string>();
  for (const p of [...aptos].sort((a, b) => carga(a.id) - carga(b.id))) {
    for (const h of horariosLibres(fecha, servicio, p, ctx)) if (!porHora.has(h)) porHora.set(h, p.id);
  }
  return [...porHora.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([hora, profesionalId]) => ({ hora, profesionalId }));
}

/** ¿El horario sigue libre? Se vuelve a validar justo antes de guardar, por si alguien lo tomó. */
export function estaLibre(fecha: string, inicio: string, servicio: Servicio, profesional: Profesional, ctx: Contexto): boolean {
  return horariosLibres(fecha, servicio, profesional, ctx).includes(inicio);
}

/** Duración 0 = "no se muestra al público"; en la agenda se reservan 30 minutos. */
export const duracionEfectiva = (s: Pick<Servicio, "duracion">) => (s.duracion > 0 ? s.duracion : 30);

export const finDe = (inicio: string, duracion: number) => aHHMM(aMin(inicio) + duracion);

/** Minutos de trabajo de un profesional en una fecha (para calcular ocupación). */
export const minutosLaborables = (profesional: Profesional, fecha: string) =>
  (profesional.horario[diaSemana(fecha)] ?? []).reduce((acc, [a, b]) => acc + aMin(b) - aMin(a), 0);
