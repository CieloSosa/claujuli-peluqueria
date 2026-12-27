import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { profesionalPorId, servicioPorId, useConfig } from "../lib/config";
import { buscarTurnos, cancelarComoCliente, useDatos } from "../lib/store";
import type { Turno } from "../lib/tipos";
import { fechaLarga, precio } from "../lib/fechas";
import { linkGoogleCalendar } from "../lib/calendario";
import Icono from "../components/Icono";

const HORAS_CANCELACION = 24;

export default function MisTurnos() {
  useConfig();
  useDatos(); // re-render al cancelar
  const [consulta, setConsulta] = useState("");
  const [buscado, setBuscado] = useState("");
  const [aCancelar, setACancelar] = useState<string | null>(null);
  const [resultados, setResultados] = useState<Turno[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const buscar = (q: string) => {
    if (!q) return setResultados([]);
    setCargando(true);
    buscarTurnos(q).then((r) => { setResultados(r); setError(""); }).catch(() => setError("No pudimos buscar. Intentá de nuevo.")).finally(() => setCargando(false));
  };
  useEffect(() => { buscar(buscado); }, [buscado]); // eslint-disable-line react-hooks/exhaustive-deps

  const puedeCancelar = (fecha: string, inicio: string) =>
    (new Date(`${fecha}T${inicio}:00`).getTime() - Date.now()) / 36e5 >= HORAS_CANCELACION;

  return (
    <main className="pagina-reserva">
      <div className="contenedor angosto">
        <Link to="/" className="volver"><Icono n="volver" t={16} /> Volver al inicio</Link>
        <h1 className="titulo-pagina">Mis turnos</h1>
        <p className="texto-grande">Ingresá tu código de reserva (por ejemplo <b>CJ-7K3Q9M</b>) o el teléfono con el que reservaste.</p>
        <form className="buscador" onSubmit={(e) => { e.preventDefault(); setBuscado(consulta); }}>
          <Icono n="buscar" />
          <input value={consulta} onChange={(e) => setConsulta(e.target.value)} placeholder="Código o teléfono" aria-label="Código o teléfono" />
          <button className="btn btn-principal" type="submit">Buscar</button>
        </form>

        {error && <p className="error" style={{ marginTop: 14 }}>{error}</p>}
        {buscado && !cargando && !error && resultados.length === 0 && (
          <div className="vacio-estado">
            <Icono n="calendario" t={32} />
            <p>No encontramos turnos próximos con ese dato.</p>
            <Link to="/reservar" className="btn btn-linea">Reservar un turno</Link>
          </div>
        )}

        <div className="lista-turnos">
          {resultados.map((t) => {
            const s = servicioPorId(t.servicioId)!, p = profesionalPorId(t.profesionalId)!;
            const cancelado = t.estado === "cancelado";
            return (
              <article key={t.id} className={`turno-cliente ${cancelado ? "cancelado" : ""}`}>
                <div className="turno-fecha"><b>{t.inicio}</b><small>{fechaLarga(t.fecha)}</small></div>
                <div className="turno-info">
                  <h3>{s.nombre}</h3>
                  <p>Con {p.nombre} · {precio(s.precio)} · Código {t.codigo}</p>
                  {cancelado && <span className="estado estado-cancelado">Cancelado</span>}
                </div>
                {!cancelado && (
                  <div className="turno-acciones">
                    <a className="btn btn-linea btn-chico" href={linkGoogleCalendar(t)} target="_blank" rel="noopener"><Icono n="calendario" t={15} /> Calendario</a>
                    {aCancelar === t.id ? (
                      <span className="confirmar-cancelar">¿Seguro?
                        <button className="btn btn-peligro btn-chico" onClick={async () => { try { await cancelarComoCliente(t.codigo, t.id); buscar(buscado); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo cancelar."); } setACancelar(null); }}>Sí, cancelar</button>
                        <button className="btn btn-linea btn-chico" onClick={() => setACancelar(null)}>No</button>
                      </span>
                    ) : puedeCancelar(t.fecha, t.inicio) ? (
                      <button className="btn btn-linea btn-chico" onClick={() => setACancelar(t.id)}><Icono n="x" t={15} /> Cancelar</button>
                    ) : (
                      <small className="ayuda">Faltan menos de {HORAS_CANCELACION} h: para cancelar, llamanos.</small>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
