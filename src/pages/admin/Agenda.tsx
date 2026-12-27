import { useEffect, useMemo, useState } from "react";
import { NEGOCIO, PROFESIONALES, SERVICIOS, profesionalPorId, servicioPorId, useConfig } from "../../lib/config";
import { horariosLibres, minutosLaborables } from "../../lib/disponibilidad";
import { aMin, diaSemana, fechaLarga, hoyISO, minutosAhora, precio, sumarDias } from "../../lib/fechas";
import { bloquear, cambiarEstado, confirmarSenaRecibida, linkComprobante, contexto, ErrorReserva, normalizarTel, quitarBloqueo, reservar, useDatos } from "../../lib/store";
import type { EstadoTurno, Turno } from "../../lib/tipos";
import Icono from "../../components/Icono";

const DESDE = 9 * 60, HASTA = 21 * 60, PX = 1.25; // px por minuto
const ETIQUETA: Record<EstadoTurno, string> = { pendiente_pago: "Esperando seña", confirmado: "Confirmado", atendido: "Atendido", ausente: "Ausente", cancelado: "Cancelado" };

export default function Agenda() {
  useConfig();
  const datos = useDatos();
  const [fecha, setFecha] = useState(hoyISO());
  const [seleccion, setSeleccion] = useState<Turno | null>(null);
  const [modal, setModal] = useState<"turno" | "bloqueo" | null>(null);
  const [verCancelados, setVerCancelados] = useState(false);
  const [ahora, setAhora] = useState(minutosAhora());
  useEffect(() => { const i = setInterval(() => setAhora(minutosAhora()), 60_000); return () => clearInterval(i); }, []);

  const delDia = datos.turnos.filter((t) => t.fecha === fecha);
  const activos = delDia.filter((t) => t.estado !== "cancelado");
  const visibles = verCancelados ? delDia : activos;
  const ingresos = activos.filter((t) => t.estado !== "ausente").reduce((a, t) => a + (servicioPorId(t.servicioId)?.precio ?? 0), 0);
  const laborables = PROFESIONALES.reduce((a, p) => a + minutosLaborables(p, fecha), 0);
  const ocupadosMin = activos.reduce((a, t) => a + aMin(t.fin) - aMin(t.inicio), 0);
  const ocupacion = laborables ? Math.round((ocupadosMin / laborables) * 100) : 0;
  const proximo = fecha === hoyISO() ? activos.filter((t) => t.estado === "confirmado" && aMin(t.inicio) >= ahora).sort((a, b) => a.inicio.localeCompare(b.inicio))[0] : undefined;

  // mantener la ficha abierta sincronizada con los cambios
  const sel = seleccion ? datos.turnos.find((t) => t.id === seleccion.id) ?? null : null;

  return (
    <div className="agenda">
      <header className="admin-cabeza">
        <div>
          <p className="sobretitulo">Agenda</p>
          <h1>{fecha === hoyISO() ? "Hoy, " : ""}{fechaLarga(fecha)}</h1>
        </div>
        <div className="agenda-controles">
          <div className="grupo-botones">
            <button className="btn btn-linea btn-chico" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior"><Icono n="izq" /></button>
            <button className="btn btn-linea btn-chico" onClick={() => setFecha(hoyISO())}>Hoy</button>
            <button className="btn btn-linea btn-chico" onClick={() => setFecha(sumarDias(fecha, 1))} aria-label="Día siguiente"><Icono n="der" /></button>
          </div>
          <input type="date" className="input-fecha" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
          <button className="btn btn-linea btn-chico" onClick={() => setModal("bloqueo")}><Icono n="bloqueo" t={16} /> Bloquear horario</button>
          <button className="btn btn-principal btn-chico" onClick={() => setModal("turno")}><Icono n="mas" t={16} /> Nuevo turno</button>
        </div>
      </header>

      <div className="kpis">
        <div className="kpi"><small>Turnos</small><b>{activos.length}</b><span>{delDia.length - activos.length} cancelados</span></div>
        <div className="kpi"><small>Facturación estimada</small><b>{precio(ingresos)}</b><span>sin contar ausentes</span></div>
        <div className="kpi"><small>Ocupación</small><b>{ocupacion}%</b><div className="barra"><i style={{ width: `${Math.min(ocupacion, 100)}%` }} /></div></div>
        <div className="kpi"><small>Próximo turno</small>{proximo ? <><b>{proximo.inicio}</b><span>{proximo.cliente.nombre} · {servicioPorId(proximo.servicioId)?.nombre}</span></> : <><b>—</b><span>{fecha === hoyISO() ? "No quedan turnos hoy" : "Solo para hoy"}</span></>}</div>
      </div>

      <label className="check"><input type="checkbox" checked={verCancelados} onChange={(e) => setVerCancelados(e.target.checked)} /> Mostrar cancelados</label>

      <div className="calendario">
        <div className="cal-horas" style={{ height: (HASTA - DESDE) * PX }}>
          {Array.from({ length: (HASTA - DESDE) / 60 + 1 }, (_, i) => <span key={i} style={{ top: i * 60 * PX }}>{String(9 + i).padStart(2, "0")}:00</span>)}
        </div>
        {PROFESIONALES.map((p) => {
          const franjas = p.horario[diaSemana(fecha)] ?? [];
          return (
            <div key={p.id} className="cal-col">
              <div className="cal-cabeza"><span className="avatar" style={p.foto ? { backgroundImage: `url(${p.foto})`, borderColor: p.color } : { background: p.color, borderColor: p.color }} /><div><b>{p.nombre.split(" ")[0]}</b><small>{franjas.length ? franjas.map(([a, b]) => `${a}–${b}`).join(" · ") : "No trabaja"}</small></div></div>
              <div className="cal-cuerpo" style={{ height: (HASTA - DESDE) * PX }}>
                {Array.from({ length: (HASTA - DESDE) / 60 }, (_, i) => <div key={i} className="cal-linea" style={{ top: i * 60 * PX }} />)}
                {franjas.map(([a, b]) => <div key={a} className="cal-franja" style={{ top: (aMin(a) - DESDE) * PX, height: (aMin(b) - aMin(a)) * PX }} />)}
                {datos.bloqueos.filter((b) => b.profesionalId === p.id && b.fecha === fecha).map((b) => (
                  <button key={b.id} className="cal-bloqueo" style={{ top: (aMin(b.inicio) - DESDE) * PX, height: (aMin(b.fin) - aMin(b.inicio)) * PX }}
                    onClick={() => confirm(`¿Quitar el bloqueo "${b.motivo}" de ${b.inicio} a ${b.fin}?`) && quitarBloqueo(b.id)} title="Quitar bloqueo">
                    <Icono n="bloqueo" t={14} /> {b.motivo} <small>{b.inicio}–{b.fin}</small>
                  </button>
                ))}
                {visibles.filter((t) => t.profesionalId === p.id).map((t) => {
                  const s = servicioPorId(t.servicioId)!;
                  const alto = (aMin(t.fin) - aMin(t.inicio)) * PX;
                  return (
                    <button key={t.id} className={`cal-turno est-${t.estado} ${sel?.id === t.id ? "activo" : ""}`}
                      style={{ top: (aMin(t.inicio) - DESDE) * PX, height: alto, ["--c" as string]: p.color }} onClick={() => setSeleccion(t)}>
                      <b>{t.inicio} · {t.cliente.nombre}</b>
                      {alto > 40 && <small>{s.nombre}</small>}
                      {t.estado !== "confirmado" && alto > 58 && <em>{ETIQUETA[t.estado]}</em>}
                    </button>
                  );
                })}
                {fecha === hoyISO() && ahora > DESDE && ahora < HASTA && <div className="cal-ahora" style={{ top: (ahora - DESDE) * PX }} />}
              </div>
            </div>
          );
        })}
      </div>

      {sel && <FichaTurno turno={sel} onCerrar={() => setSeleccion(null)} />}
      {modal === "turno" && <NuevoTurno fecha={fecha} onCerrar={() => setModal(null)} />}
      {modal === "bloqueo" && <NuevoBloqueo fecha={fecha} onCerrar={() => setModal(null)} />}
    </div>
  );
}

function FichaTurno({ turno, onCerrar }: { turno: Turno; onCerrar: () => void }) {
  const s = servicioPorId(turno.servicioId)!, p = profesionalPorId(turno.profesionalId)!;
  const tel = normalizarTel(turno.cliente.telefono);
  const recordatorio = `Hola ${turno.cliente.nombre.split(" ")[0]}! Te recordamos tu turno de ${s.nombre} con ${p.nombre.split(" ")[0]} el ${fechaLarga(turno.fecha)} a las ${turno.inicio} h. ¡Te esperamos!`;
  return (
    <div className="panel-lateral-fondo" onClick={onCerrar}>
      <aside className="panel-lateral" onClick={(e) => e.stopPropagation()}>
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="x" /></button>
        <span className={`estado estado-${turno.estado}`}>{ETIQUETA[turno.estado]}</span>
        <h2>{turno.cliente.nombre}</h2>
        <p className="ficha-sub">{s.nombre} · {precio(s.precio)}{turno.senaPagada ? ` · Seña pagada ${precio(turno.senaPagada)}` : ""}</p>
        <dl className="ficha">
          <div><dt>Fecha</dt><dd>{fechaLarga(turno.fecha)}</dd></div>
          <div><dt>Horario</dt><dd>{turno.inicio} a {turno.fin} h</dd></div>
          <div><dt>Profesional</dt><dd>{p.nombre}</dd></div>
          <div><dt>Teléfono</dt><dd>{turno.cliente.telefono}</dd></div>
          {turno.cliente.email && <div><dt>Email</dt><dd>{turno.cliente.email}</dd></div>}
          {turno.cliente.notas && <div><dt>Notas</dt><dd>{turno.cliente.notas}</dd></div>}
          <div><dt>Código</dt><dd>{turno.codigo} · reservado {turno.origen === "web" ? "online" : "en el local"}</dd></div>
        </dl>
        <a className="btn btn-linea btn-bloque" href={`https://wa.me/549${tel}?text=${encodeURIComponent(recordatorio)}`} target="_blank" rel="noopener"><Icono n="whatsapp" /> Enviar recordatorio por WhatsApp</a>
        <div className="ficha-acciones">
          {turno.comprobante && <button className="btn btn-linea" onClick={async () => { const u = await linkComprobante(turno.comprobante!); if (u) window.open(u, "_blank", "noopener"); else alert("No se pudo abrir el comprobante."); }}>Ver comprobante</button>}
          {turno.estado === "pendiente_pago" && <button className="btn btn-principal" onClick={() => confirmarSenaRecibida(turno.id, NEGOCIO.sena?.monto ?? 0)}><Icono n="check" /> Seña recibida</button>}
          {turno.estado !== "atendido" && turno.estado !== "pendiente_pago" && <button className="btn btn-principal" onClick={() => cambiarEstado(turno.id, "atendido")}><Icono n="check" /> Atendido</button>}
          {turno.estado !== "ausente" && turno.estado !== "cancelado" && <button className="btn btn-linea" onClick={() => cambiarEstado(turno.id, "ausente")}>Ausente</button>}
          {turno.estado !== "cancelado" && <button className="btn btn-peligro" onClick={() => cambiarEstado(turno.id, "cancelado")}>Cancelar</button>}
          {turno.estado !== "confirmado" && <button className="btn btn-linea" onClick={() => cambiarEstado(turno.id, "confirmado")}>Volver a confirmado</button>}
        </div>
      </aside>
    </div>
  );
}

function Modal({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Icono n="x" /></button>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function NuevoTurno({ fecha: fechaInicial, onCerrar }: { fecha: string; onCerrar: () => void }) {
  const datos = useDatos();
  const [servicioId, setServicioId] = useState(SERVICIOS[0].id);
  const servicio = servicioPorId(servicioId)!;
  const [profId, setProfId] = useState(servicio.profesionales[0]);
  const [fecha, setFecha] = useState(fechaInicial < hoyISO() ? hoyISO() : fechaInicial);
  const [hora, setHora] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState("");
  const prof = profesionalPorId(profId)!;
  const libres = useMemo(() => horariosLibres(fecha, servicio, prof, { ...contexto(datos), anticipacion: 0 }), [fecha, servicio, prof, datos]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hora) return setError("Elegí un horario.");
    if (nombre.trim().length < 3 || telefono.replace(/\D/g, "").length < 8) return setError("Completá nombre y teléfono.");
    try { await reservar({ servicioId, profesionalId: profId, fecha, inicio: hora, cliente: { nombre, telefono }, origen: "local" }); onCerrar(); }
    catch (err) { setError(err instanceof ErrorReserva ? err.message : "No se pudo guardar el turno."); }
  };

  return (
    <Modal titulo="Nuevo turno" onCerrar={onCerrar}>
      <form className="formulario" onSubmit={guardar}>
        <label className="campo"><span>Servicio</span>
          <select value={servicioId} onChange={(e) => { const s = servicioPorId(e.target.value)!; setServicioId(s.id); if (!s.profesionales.includes(profId)) setProfId(s.profesionales[0]); setHora(""); }}>
            {SERVICIOS.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {precio(s.precio)}</option>)}
          </select></label>
        <div className="fila-2">
          <label className="campo"><span>Profesional</span>
            <select value={profId} onChange={(e) => { setProfId(e.target.value); setHora(""); }}>
              {servicio.profesionales.map((id) => <option key={id} value={id}>{profesionalPorId(id)?.nombre}</option>)}
            </select></label>
          <label className="campo"><span>Fecha</span><input type="date" value={fecha} min={hoyISO()} onChange={(e) => { setFecha(e.target.value); setHora(""); }} /></label>
        </div>
        <label className="campo"><span>Horario</span>
          <select value={hora} onChange={(e) => setHora(e.target.value)}>
            <option value="">{libres.length ? "Elegí un horario" : "Sin horarios libres ese día"}</option>
            {libres.map((h) => <option key={h} value={h}>{h}</option>)}
          </select></label>
        <div className="fila-2">
          <label className="campo"><span>Cliente</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" /></label>
          <label className="campo"><span>Teléfono</span><input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="11 2345-6789" inputMode="tel" /></label>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-principal btn-bloque" type="submit">Guardar turno</button>
      </form>
    </Modal>
  );
}

function NuevoBloqueo({ fecha: fechaInicial, onCerrar }: { fecha: string; onCerrar: () => void }) {
  const [profId, setProfId] = useState(PROFESIONALES[0].id);
  const [fecha, setFecha] = useState(fechaInicial);
  const [inicio, setInicio] = useState("13:00");
  const [fin, setFin] = useState("15:00");
  const [motivo, setMotivo] = useState("Trámite personal");
  const [error, setError] = useState("");
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (fin <= inicio) return setError("La hora de fin tiene que ser posterior al inicio.");
    bloquear({ profesionalId: profId, fecha, inicio, fin, motivo: motivo.trim() || "Bloqueado" });
    onCerrar();
  };
  return (
    <Modal titulo="Bloquear horario" onCerrar={onCerrar}>
      <p className="ayuda">Los horarios bloqueados no se ofrecen para reservar online. Los turnos ya tomados no se modifican.</p>
      <form className="formulario" onSubmit={guardar}>
        <div className="fila-2">
          <label className="campo"><span>Profesional</span>
            <select value={profId} onChange={(e) => setProfId(e.target.value)}>{PROFESIONALES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
          <label className="campo"><span>Fecha</span><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        </div>
        <div className="fila-2">
          <label className="campo"><span>Desde</span><input type="time" step={900} value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
          <label className="campo"><span>Hasta</span><input type="time" step={900} value={fin} onChange={(e) => setFin(e.target.value)} /></label>
        </div>
        <label className="campo"><span>Motivo</span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-principal btn-bloque" type="submit">Bloquear</button>
      </form>
    </Modal>
  );
}
