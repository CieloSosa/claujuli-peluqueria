import { useMemo, useState } from "react";
import { PROFESIONALES, SERVICIOS, servicioPorId, useConfig } from "../../lib/config";
import { minutosLaborables } from "../../lib/disponibilidad";
import { aMin, diaSemana, fechaCorta, hoyISO, nombreDiaN, precio, sumarDias } from "../../lib/fechas";
import { useDatos } from "../../lib/store";

const RANGOS = { 7: "Últimos 7 días", 14: "Últimos 14 días", 28: "Últimas 4 semanas" } as const;

export default function Metricas() {
  useConfig();
  const { turnos } = useDatos();
  const [dias, setDias] = useState<7 | 14 | 28>(28);
  const hoy = hoyISO();
  const desde = sumarDias(hoy, -dias + 1);

  const m = useMemo(() => {
    const enRango = turnos.filter((t) => t.fecha >= desde && t.fecha <= hoy);
    const atendidos = enRango.filter((t) => t.estado === "atendido");
    const pasados = enRango.filter((t) => t.estado === "atendido" || t.estado === "ausente");
    const facturacion = atendidos.reduce((a, t) => a + (servicioPorId(t.servicioId)?.precio ?? 0), 0);
    const ausentismo = pasados.length ? Math.round((enRango.filter((t) => t.estado === "ausente").length / pasados.length) * 100) : 0;
    const online = enRango.length ? Math.round((enRango.filter((t) => t.origen === "web").length / enRango.length) * 100) : 0;

    let laborables = 0;
    for (let i = 0; i < dias; i++) for (const p of PROFESIONALES) laborables += minutosLaborables(p, sumarDias(desde, i));
    const ocupados = enRango.filter((t) => t.estado !== "cancelado").reduce((a, t) => a + aMin(t.fin) - aMin(t.inicio), 0);

    const porDia = Array.from({ length: dias }, (_, i) => {
      const f = sumarDias(desde, i);
      return { f, total: atendidos.filter((t) => t.fecha === f).reduce((a, t) => a + (servicioPorId(t.servicioId)?.precio ?? 0), 0) };
    });
    const porServicio = SERVICIOS.map((s) => ({ s, n: atendidos.filter((t) => t.servicioId === s.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    const porProf = PROFESIONALES.map((p) => {
      const ts = atendidos.filter((t) => t.profesionalId === p.id);
      return { p, n: ts.length, total: ts.reduce((a, t) => a + (servicioPorId(t.servicioId)?.precio ?? 0), 0) };
    });
    const porDiaSemana = [1, 2, 3, 4, 5, 6].map((d) => ({ d, n: enRango.filter((t) => t.estado !== "cancelado" && diaSemana(t.fecha) === d).length }));
    const proximos = turnos.filter((t) => t.estado === "confirmado" && t.fecha > hoy && t.fecha <= sumarDias(hoy, 7)).length;
    return { facturacion, atendidos: atendidos.length, ticket: atendidos.length ? Math.round(facturacion / atendidos.length) : 0, ausentismo, online,
      ocupacion: laborables ? Math.round((ocupados / laborables) * 100) : 0, porDia, porServicio, porProf, porDiaSemana, proximos };
  }, [turnos, desde, hoy, dias]);

  const maxDia = Math.max(1, ...m.porDia.map((x) => x.total));
  const maxServ = Math.max(1, ...m.porServicio.map((x) => x.n));
  const maxDS = Math.max(1, ...m.porDiaSemana.map((x) => x.n));
  const maxProf = Math.max(1, ...m.porProf.map((x) => x.total));

  return (
    <div>
      <header className="admin-cabeza">
        <div><p className="sobretitulo">Métricas</p><h1>Cómo viene el negocio</h1></div>
        <div className="chips">
          {(Object.keys(RANGOS) as unknown as (7 | 14 | 28)[]).map((d) => <button key={d} className={`chip ${+d === dias ? "activo" : ""}`} onClick={() => setDias(+d as 7 | 14 | 28)}>{RANGOS[d]}</button>)}
        </div>
      </header>

      <div className="kpis kpis-5">
        <div className="kpi"><small>Facturación</small><b>{precio(m.facturacion)}</b><span>{m.atendidos} turnos atendidos</span></div>
        <div className="kpi"><small>Ticket promedio</small><b>{precio(m.ticket)}</b><span>por turno</span></div>
        <div className="kpi"><small>Ocupación de agenda</small><b>{m.ocupacion}%</b><div className="barra"><i style={{ width: `${Math.min(m.ocupacion, 100)}%` }} /></div></div>
        <div className="kpi"><small>Ausentismo</small><b>{m.ausentismo}%</b><span>clientes que no vinieron</span></div>
        <div className="kpi"><small>Reservas online</small><b>{m.online}%</b><span>{m.proximos} turnos en los próximos 7 días</span></div>
      </div>

      <section className="tarjeta-admin">
        <h3>Facturación por día</h3>
        <div className="grafico-barras" role="img" aria-label="Facturación por día">
          {m.porDia.map((x) => (
            <div key={x.f} className="gb-col" title={`${fechaCorta(x.f)}: ${precio(x.total)}`}>
              <i style={{ height: `${(x.total / maxDia) * 100}%` }} className={x.f === hoy ? "hoy" : ""} />
              {dias <= 14 || diaSemana(x.f) === 1 ? <small>{fechaCorta(x.f)}</small> : <small />}
            </div>
          ))}
        </div>
      </section>

      <div className="grilla-admin">
        <section className="tarjeta-admin">
          <h3>Servicios más pedidos</h3>
          {m.porServicio.map(({ s, n }) => (
            <div key={s.id} className="fila-barra"><span>{s.nombre}</span><div className="barra"><i style={{ width: `${(n / maxServ) * 100}%` }} /></div><b>{n}</b></div>
          ))}
        </section>
        <section className="tarjeta-admin">
          <h3>Por profesional</h3>
          {m.porProf.map(({ p, n, total }) => (
            <div key={p.id} className="fila-barra"><span><i className="punto" style={{ background: p.color }} />{p.nombre.split(" ")[0]} <small>({n})</small></span>
              <div className="barra"><i style={{ width: `${(total / maxProf) * 100}%`, background: p.color }} /></div><b>{precio(total)}</b></div>
          ))}
          <h3 className="mt">Días con más movimiento</h3>
          <div className="dias-semana">
            {m.porDiaSemana.map(({ d, n }) => (
              <div key={d}><div className="ds-barra"><i style={{ height: `${(n / maxDS) * 100}%` }} /></div><small>{nombreDiaN(d).slice(0, 3)}</small></div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
