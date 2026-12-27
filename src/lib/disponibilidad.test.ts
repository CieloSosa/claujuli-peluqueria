import { describe, expect, it } from "vitest";
import { estaLibre, horariosCualquiera, horariosLibres, minutosLaborables, type Contexto } from "./disponibilidad";
import type { Profesional, Servicio, Turno } from "./tipos";

// 2026-12-15 es martes (día 2)
const MARTES = "2026-12-15";
const DOMINGO = "2026-12-13";

const ana: Profesional = {
  id: "ana", nombre: "Ana", rol: "", bio: "", foto: "", color: "",
  horario: { 2: [["10:00", "12:00"], ["13:00", "14:00"]] },
};
const beto: Profesional = { ...ana, id: "beto", nombre: "Beto", horario: { 2: [["10:00", "12:00"]] } };

const corte: Servicio = { id: "corte", nombre: "Corte", categoria: "Cabello", duracion: 60, precio: 1000, descripcion: "", imagen: "", profesionales: ["ana", "beto"], activo: true };
const uñas: Servicio = { ...corte, id: "unas", profesionales: ["beto"] };

const turno = (p: Partial<Turno>): Turno => ({
  id: Math.random().toString(), codigo: "X", servicioId: "corte", profesionalId: "ana", fecha: MARTES,
  inicio: "10:00", fin: "11:00", cliente: { nombre: "C", telefono: "1" }, estado: "confirmado", origen: "web", creadoEn: "", ...p,
});

const ctx = (p: Partial<Contexto> = {}): Contexto => ({ turnos: [], bloqueos: [], hoy: "2026-12-10", minutosAhora: 0, paso: 30, ...p });

describe("horariosLibres", () => {
  it("ofrece horarios dentro de las franjas, sin pasarse del cierre", () => {
    expect(horariosLibres(MARTES, corte, ana, ctx())).toEqual(["10:00", "10:30", "11:00", "13:00"]);
  });

  it("no ofrece nada si el profesional no trabaja ese día", () => {
    expect(horariosLibres(DOMINGO, corte, ana, ctx())).toEqual([]);
  });

  it("no ofrece nada si el profesional no hace ese servicio", () => {
    expect(horariosLibres(MARTES, uñas, ana, ctx())).toEqual([]);
  });

  it("evita superponerse con turnos existentes", () => {
    const c = ctx({ turnos: [turno({ inicio: "10:30", fin: "11:30" })] });
    expect(horariosLibres(MARTES, corte, ana, c)).toEqual(["13:00"]);
  });

  it("ignora los turnos cancelados", () => {
    const c = ctx({ turnos: [turno({ inicio: "10:30", fin: "11:30", estado: "cancelado" })] });
    expect(horariosLibres(MARTES, corte, ana, c)).toContain("10:30");
  });

  it("respeta los bloqueos de agenda", () => {
    const c = ctx({ bloqueos: [{ id: "b", profesionalId: "ana", fecha: MARTES, inicio: "10:00", fin: "12:00", motivo: "" }] });
    expect(horariosLibres(MARTES, corte, ana, c)).toEqual(["13:00"]);
  });

  it("hoy no ofrece horarios pasados ni dentro de la anticipación mínima", () => {
    const c = ctx({ hoy: MARTES, minutosAhora: 9 * 60 + 40, anticipacion: 60 }); // 9:40 + 60 min = 10:40
    expect(horariosLibres(MARTES, corte, ana, c)).toEqual(["11:00", "13:00"]);
  });

  it("no ofrece fechas pasadas", () => {
    expect(horariosLibres(MARTES, corte, ana, ctx({ hoy: "2026-12-20" }))).toEqual([]);
  });
});

describe("horariosCualquiera", () => {
  it("une los horarios de todos y asigna al profesional con menos turnos", () => {
    const c = ctx({ turnos: [turno({ profesionalId: "ana", inicio: "13:00", fin: "14:00" })] });
    const r = horariosCualquiera(MARTES, corte, [ana, beto], c);
    expect(r.map((x) => x.hora)).toEqual(["10:00", "10:30", "11:00"]);
    expect(r.every((x) => x.profesionalId === "beto")).toBe(true);
  });
});

describe("estaLibre", () => {
  it("detecta cuando el horario ya fue tomado", () => {
    expect(estaLibre(MARTES, "10:00", corte, ana, ctx())).toBe(true);
    expect(estaLibre(MARTES, "10:00", corte, ana, ctx({ turnos: [turno({})] }))).toBe(false);
  });
});

describe("minutosLaborables", () => {
  it("suma todas las franjas del día", () => {
    expect(minutosLaborables(ana, MARTES)).toBe(180);
    expect(minutosLaborables(ana, DOMINGO)).toBe(0);
  });
});
