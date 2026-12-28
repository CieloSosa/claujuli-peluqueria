import { useMemo, useState } from "react";
import { servicioPorId, useConfig } from "../../lib/config";
import { fechaCorta, hoyISO, precio } from "../../lib/fechas";
import { normalizarTel, useDatos } from "../../lib/store";
import Icono from "../../components/Icono";

type Orden = "visitas" | "gasto" | "ultima" | "nombre";

export default function Clientes() {
  useConfig();
  const { turnos } = useDatos();
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState<Orden>("visitas");
  const hoy = hoyISO();

  // Se agrupan los turnos por teléfono: así se arma la ficha de cada cliente sin una tabla aparte.
  const clientes = useMemo(() => {
    const m = new Map<string, { nombre: string; telefono: string; email?: string; visitas: number; ausencias: number; gasto: number; ultima: string; proximo?: string; servicios: Record<string, number> }>();
    for (const t of turnos) {
      const k = normalizarTel(t.cliente.telefono);
      const c = m.get(k) ?? { nombre: t.cliente.nombre, telefono: t.cliente.telefono, email: t.cliente.email, visitas: 0, ausencias: 0, gasto: 0, ultima: "", servicios: {} };
      if (t.estado === "atendido") {
        c.visitas++; c.gasto += servicioPorId(t.servicioId)?.precio ?? 0;
        if (t.fecha > c.ultima) c.ultima = t.fecha;
        c.servicios[t.servicioId] = (c.servicios[t.servicioId] ?? 0) + 1;
      }
      if (t.estado === "ausente") c.ausencias++;
      if (t.estado === "confirmado" && t.fecha >= hoy && (!c.proximo || t.fecha < c.proximo)) c.proximo = t.fecha;
      m.set(k, c);
    }
    return [...m.values()];
  }, [turnos, hoy]);

  const lista = clientes
    .filter((c) => !q || c.nombre.toLowerCase().includes(q.toLowerCase()) || normalizarTel(c.telefono).includes(normalizarTel(q) || "§"))
    .sort((a, b) => orden === "nombre" ? a.nombre.localeCompare(b.nombre) : orden === "gasto" ? b.gasto - a.gasto : orden === "ultima" ? b.ultima.localeCompare(a.ultima) : b.visitas - a.visitas);

  const favorito = (s: Record<string, number>) => {
    const top = Object.entries(s).sort((a, b) => b[1] - a[1])[0];
    return top ? servicioPorId(top[0])?.nombre : "—";
  };

  return (
    <div>
      <header className="admin-cabeza">
        <div><p className="sobretitulo">Clientes</p><h1>{clientes.length} clientes</h1></div>
        <div className="agenda-controles">
          <div className="buscador buscador-chico"><Icono n="buscar" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o teléfono" /></div>
          <select className="input-fecha" value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Ordenar">
            <option value="visitas">Más visitas</option><option value="gasto">Mayor gasto</option><option value="ultima">Visita más reciente</option><option value="nombre">Nombre</option>
          </select>
        </div>
      </header>
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead><tr><th>Cliente</th><th>Teléfono</th><th className="num">Visitas</th><th className="num">Gastó</th><th>Última visita</th><th>Próximo turno</th><th>Servicio favorito</th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.telefono}>
                <td><div className="celda-cliente"><span className="inicial">{c.nombre[0]}</span><div><b>{c.nombre}</b>{c.ausencias > 0 && <small className="alerta-txt">{c.ausencias} {c.ausencias === 1 ? "ausencia" : "ausencias"}</small>}</div></div></td>
                <td><a href={`https://wa.me/549${normalizarTel(c.telefono)}`} target="_blank" rel="noopener" className="enlace">{c.telefono}</a></td>
                <td className="num" data-et="Visitas">{c.visitas}</td>
                <td className="num" data-et="Gastó">{precio(c.gasto)}</td>
                <td data-et="Última visita">{c.ultima ? fechaCorta(c.ultima) : "—"}</td>
                <td data-et="Próximo turno">{c.proximo ? <span className="estado estado-confirmado">{fechaCorta(c.proximo)}</span> : "—"}</td>
                <td data-et="Servicio favorito">{favorito(c.servicios)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lista.length && <p className="ayuda centrado">No hay clientes que coincidan con la búsqueda.</p>}
      </div>
    </div>
  );
}
