import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { NEGOCIO, SERVICIOS, cobroMP, getConfig, profesionalPorId, profesionalesReservables, servicioPorId, useConfig } from "../lib/config";
import { linkAvisoWhatsApp } from "../lib/avisos";
import { horariosCualquiera, horariosLibres } from "../lib/disponibilidad";
import { duracionTexto, fechaCorta, fechaLarga, hoyISO, mesCorto, nombreDiaCorto, precio, sumarDias, desdeISO } from "../lib/fechas";
import { contexto, elegirTransferencia, ErrorReserva, iniciarPago, reservar, useDatos } from "../lib/store";
import { descargarICS, linkGoogleCalendar } from "../lib/calendario";
import type { Turno } from "../lib/tipos";
import Icono from "../components/Icono";

const PASOS = ["Servicio", "Profesional", "Día y hora", "Tus datos"];
const CUALQUIERA = "cualquiera";

export default function Reservar() {
  useConfig();
  const [params] = useSearchParams();
  const datos = useDatos();
  const inicialServ = servicioPorId(params.get("servicio") ?? "")?.id ?? "";
  const inicialProf = profesionalPorId(params.get("profesional") ?? "")?.id ?? "";

  // Si viene un servicio con un solo profesional, se saltea el paso "¿Con quién?"
  const reservablesDe = (sid: string) => profesionalesReservables().filter((p) => servicioPorId(sid)?.profesionales.includes(p.id));
  const unico = inicialServ && reservablesDe(inicialServ).length === 1 ? reservablesDe(inicialServ)[0].id : "";
  const [paso, setPaso] = useState(inicialServ ? (unico ? 2 : 1) : 0);
  const [servicioId, setServicioId] = useState(inicialServ);
  const [profId, setProfId] = useState(unico || inicialProf);
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState<{ hora: string; profesionalId: string } | null>(null);
  const [cliente, setCliente] = useState({ nombre: "", telefono: "", email: "", notas: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [confirmado, setConfirmado] = useState<Turno | null>(null);

  const servicio = servicioPorId(servicioId);
  const profesionales = profesionalesReservables().filter((p) => servicio?.profesionales.includes(p.id));
  const hoy = hoyISO();
  const ctx = useMemo(() => contexto(datos), [datos]);

  // Horarios disponibles por día (para marcar días sin lugar y para la grilla de horas)
  const disponibilidad = useMemo(() => {
    if (!servicio || !profId) return new Map<string, { hora: string; profesionalId: string }[]>();
    const m = new Map<string, { hora: string; profesionalId: string }[]>();
    for (let i = 0; i < NEGOCIO.diasReserva; i++) {
      const f = sumarDias(hoy, i);
      if (profId === CUALQUIERA) m.set(f, horariosCualquiera(f, servicio, profesionalesReservables(), ctx));
      else {
        const p = profesionalPorId(profId)!;
        m.set(f, horariosLibres(f, servicio, p, ctx).map((h) => ({ hora: h, profesionalId: p.id })));
      }
    }
    return m;
  }, [servicio, profId, ctx, hoy]);

  const elegirServicio = (id: string) => {
    setServicioId(id); setFecha(""); setHora(null);
    const aptos = reservablesDe(id);
    if (aptos.length === 1) { setProfId(aptos[0].id); setPaso(2); return; }
    // Si ya venía elegido un profesional que hace este servicio (desde "Reservar con…"), se mantiene
    if (profId && profId !== CUALQUIERA && aptos.some((p) => p.id === profId)) { setPaso(2); return; }
    setProfId(""); setPaso(1);
  };
  const elegirProf = (id: string) => { setProfId(id); setFecha(""); setHora(null); setPaso(2); };
  const elegirFecha = (f: string) => { setFecha(f); setHora(null); };

  const validar = () => {
    const e: Record<string, string> = {};
    if (cliente.nombre.trim().length < 3) e.nombre = "Escribí tu nombre y apellido.";
    if (cliente.telefono.replace(/\D/g, "").length < 8) e.telefono = "Ingresá un teléfono válido (con código de área).";
    if (cliente.email && !/^\S+@\S+\.\S+$/.test(cliente.email)) e.email = "Revisá el email.";
    setErrores(e);
    return Object.keys(e).length === 0;
  };

  const [enviando, setEnviando] = useState(false);
  const [pendiente, setPendiente] = useState<Turno | null>(null);
  const sena = NEGOCIO.sena?.activa && NEGOCIO.sena.monto > 0 ? NEGOCIO.sena.monto : 0;
  const permiteMP = NEGOCIO.sena?.mp !== false;
  const cobroMp = cobroMP(sena, NEGOCIO.sena?.recargoMp);
  const recargoMp = cobroMp - sena;
  const permiteTransf = NEGOCIO.sena?.transferencia !== false && !!NEGOCIO.sena?.alias;
  const [metodo, setMetodo] = useState<"mp" | "transf">(NEGOCIO.sena?.mp !== false ? "mp" : "transf");
  const confirmar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validar() || !servicio || !hora || enviando) return;
    setEnviando(true);
    let reservado: Turno | null = pendiente;
    try {
      reservado = reservado ?? await reservar({ servicioId: servicio.id, profesionalId: hora.profesionalId, fecha, inicio: hora.hora, cliente });
      if (reservado.estado === "pendiente_pago") {
        setPendiente(reservado);
        if (metodo === "transf" && permiteTransf) {
          await elegirTransferencia(reservado.id);
          window.location.hash = `#/turno-listo?id=${reservado.id}&pago=transferencia`;
          return;
        }
        window.location.href = await iniciarPago(reservado.id); // va a Mercado Pago; al volver confirma el turno
        return;
      }
      setConfirmado(reservado);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      if (reservado?.estado === "pendiente_pago") setErrorGeneral(e instanceof Error ? e.message : "No pudimos abrir Mercado Pago. Probá de nuevo.");
      else if (e instanceof ErrorReserva) { setErrorGeneral(e.message); setHora(null); setPaso(2); }
      else setErrorGeneral("No pudimos confirmar el turno. Revisá tu conexión e intentá de nuevo.");
    } finally { setEnviando(false); }
  };

  if (confirmado) return <Confirmacion turno={confirmado} />;

  const horasDelDia = fecha ? disponibilidad.get(fecha) ?? [] : [];
  const mañana = horasDelDia.filter((h) => h.hora < "14:00");
  const tarde = horasDelDia.filter((h) => h.hora >= "14:00");
  const puedeAvanzar = [!!servicio, !!profId, !!hora, true][paso];

  return (
    <main className="pagina-reserva">
      <div className="contenedor reserva-grid">
        <div>
          <Link to="/" className="volver"><Icono n="volver" t={16} /> Volver al inicio</Link>
          <h1 className="titulo-pagina">Reservá tu turno</h1>
          <ol className="pasos">
            {PASOS.map((p, i) => (
              <li key={p} className={i === paso ? "actual" : i < paso ? "hecho" : ""}>
                <button disabled={i > paso} onClick={() => setPaso(i)}><span>{i < paso ? <Icono n="check" t={14} /> : i + 1}</span>{p}</button>
              </li>
            ))}
          </ol>

          {errorGeneral && <div className="alerta alerta-error"><Icono n="x" /> {errorGeneral}</div>}

          {paso === 0 && (
            <section className="panel-paso">
              <h2>¿Qué te querés hacer?</h2>
              {profId && profId !== CUALQUIERA && (
                <p className="ayuda">Servicios de {profesionalPorId(profId)?.nombre}. <button className="enlace-boton" onClick={() => setProfId("")}>Ver todos los servicios</button></p>
              )}
              <div className="lista-opciones">
                {SERVICIOS.filter((s) => s.activo && (!profId || profId === CUALQUIERA || s.profesionales.includes(profId))).map((s) => (
                  <button key={s.id} className={`opcion ${servicioId === s.id ? "elegida" : ""}`} onClick={() => elegirServicio(s.id)}>
                    {s.imagen && <span className="opcion-foto" style={{ backgroundImage: `url(${s.imagen})` }} />}
                    <span className="opcion-txt"><b>{s.nombre}</b><small>{s.categoria}{s.duracion > 0 && ` · ${duracionTexto(s.duracion)}`}</small></span>
                    <span className="opcion-precio">{precio(s.precio)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {paso === 1 && servicio && (
            <section className="panel-paso">
              <h2>¿Con quién?</h2>
              <div className="lista-opciones">
                {profesionales.length > 1 && (
                  <button className={`opcion ${profId === CUALQUIERA ? "elegida" : ""}`} onClick={() => elegirProf(CUALQUIERA)}>
                    <span className="opcion-icono"><Icono n="usuarios" t={22} /></span>
                    <span className="opcion-txt"><b>Me da igual</b><small>Te mostramos todos los horarios libres</small></span>
                  </button>
                )}
                {profesionales.map((p) => (
                  <button key={p.id} className={`opcion ${profId === p.id ? "elegida" : ""}`} onClick={() => elegirProf(p.id)}>
                    <span className="opcion-foto redonda" style={p.foto ? { backgroundImage: `url(${p.foto})` } : { background: `linear-gradient(140deg, ${p.color}, #a9d6ee)` }}>{!p.foto && <span className="inicial-chica">{p.nombre[0]}</span>}</span>
                    <span className="opcion-txt"><b>{p.nombre}</b><small>{p.rol}</small></span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {paso === 2 && servicio && (
            <section className="panel-paso">
              <h2>Elegí el día y la hora</h2>
              <div className="dias" role="listbox" aria-label="Días disponibles">
                {[...disponibilidad.entries()].map(([f, hs]) => (
                  <button key={f} role="option" aria-selected={f === fecha} disabled={!hs.length} className={`dia ${f === fecha ? "elegido" : ""}`} onClick={() => elegirFecha(f)}>
                    <small>{f === hoy ? "Hoy" : nombreDiaCorto(f)}</small>
                    <b>{desdeISO(f).getDate()}</b>
                    <small>{hs.length ? `${hs.length} libres` : mesCorto(f)}</small>
                  </button>
                ))}
              </div>
              {!fecha && <p className="ayuda"><Icono n="calendario" t={16} /> Elegí un día para ver los horarios. Los días en gris no tienen lugar.</p>}
              {fecha && (
                <div className="horas">
                  <p className="dia-elegido">{fechaLarga(fecha)}</p>
                  {[["Mañana", mañana], ["Tarde", tarde]].map(([titulo, lista]) => (lista as typeof horasDelDia).length > 0 && (
                    <div key={titulo as string}>
                      <h3>{titulo as string}</h3>
                      <div className="grilla-horas">
                        {(lista as typeof horasDelDia).map((h) => (
                          <button key={h.hora} className={`hora ${hora?.hora === h.hora ? "elegida" : ""}`} onClick={() => { setHora(h); setErrorGeneral(""); }}>{h.hora}</button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {paso === 3 && (
            <form className="panel-paso formulario" onSubmit={confirmar} noValidate>
              <h2>Tus datos</h2>
              <Campo etiqueta="Nombre y apellido" error={errores.nombre}>
                <input value={cliente.nombre} onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })} autoComplete="name" placeholder="Ej: Camila Rodríguez" />
              </Campo>
              <div className="fila-2">
                <Campo etiqueta="Teléfono (WhatsApp)" error={errores.telefono}>
                  <input value={cliente.telefono} onChange={(e) => setCliente({ ...cliente, telefono: e.target.value })} inputMode="tel" autoComplete="tel" placeholder="11 2345-6789" />
                </Campo>
                <Campo etiqueta="Email (opcional)" error={errores.email}>
                  <input value={cliente.email} onChange={(e) => setCliente({ ...cliente, email: e.target.value })} type="email" autoComplete="email" placeholder="tu@email.com" />
                </Campo>
              </div>
              <Campo etiqueta="¿Algo que tengamos que saber? (opcional)">
                <textarea value={cliente.notas} onChange={(e) => setCliente({ ...cliente, notas: e.target.value })} rows={3} placeholder="Ej: tengo el pelo largo, quiero mantener el largo…" />
              </Campo>
              <p className="ayuda"><Icono n="candado" t={15} /> Usamos tus datos solo para confirmar y recordarte el turno.</p>
              {sena > 0 && (<div className="aviso-sena"><p><b>Seña de {precio(sena)}</b> para asegurar tu turno. Se descuenta del total.</p>
                {permiteMP && permiteTransf && (<div className="metodos-pago">
                  <label className={metodo === "mp" ? "sel" : ""}><input type="radio" name="metodo" checked={metodo === "mp"} onChange={() => setMetodo("mp")} /> <b>Mercado Pago</b><small>Tarjeta o dinero en cuenta. Se confirma al instante.{recargoMp > 0 ? ` Total ${precio(cobroMp)} (seña + ${precio(recargoMp)} de costo del servicio).` : ""}</small></label>
                  <label className={metodo === "transf" ? "sel" : ""}><input type="radio" name="metodo" checked={metodo === "transf"} onChange={() => setMetodo("transf")} /> <b>Transferencia</b><small>Sin costo. Te confirmamos cuando la recibimos.</small></label>
                </div>)}</div>)}
              <button className="btn btn-principal btn-grande btn-bloque" type="submit" disabled={enviando}>{enviando ? "Un momento…" : sena > 0 ? (metodo === "transf" && permiteTransf ? `Reservar y ver datos para transferir` : `Pagar ${precio(cobroMp)}`) : "Confirmar turno"}</button>
            </form>
          )}

          {paso < 3 && (
            <div className="navegacion-pasos">
              {paso > 0 ? <button className="btn btn-linea" onClick={() => setPaso(paso - 1)}><Icono n="izq" /> Atrás</button> : <span />}
              <button className="btn btn-principal" disabled={!puedeAvanzar} onClick={() => setPaso(paso + 1)}>Continuar <Icono n="flecha" /></button>
            </div>
          )}
        </div>

        <aside className="resumen">
          <h3>Tu turno</h3>
          <dl>
            <div><dt>Servicio</dt><dd>{servicio ? servicio.nombre : <span className="vacio">Sin elegir</span>}</dd></div>
            <div><dt>Profesional</dt><dd>{hora ? profesionalPorId(hora.profesionalId)?.nombre : profId === CUALQUIERA ? "El primero disponible" : profId ? profesionalPorId(profId)?.nombre : <span className="vacio">Sin elegir</span>}</dd></div>
            <div><dt>Día</dt><dd>{fecha ? `${fechaLarga(fecha)}` : <span className="vacio">Sin elegir</span>}</dd></div>
            <div><dt>Hora</dt><dd>{hora ? `${hora.hora} h` : <span className="vacio">Sin elegir</span>}</dd></div>
            {servicio && servicio.duracion > 0 && <div><dt>Duración</dt><dd>{duracionTexto(servicio.duracion)}</dd></div>}
          </dl>
          <div className="resumen-total"><span>Total</span><b>{servicio ? precio(servicio.precio) : "—"}</b></div>
          {sena > 0 && <div className="resumen-total"><span>Seña ahora</span><b>{precio(metodo === "mp" && permiteMP ? cobroMp : sena)}</b></div>}
          <p className="ayuda">{sena > 0 ? "La seña se descuenta del total. " : ""}Podés cancelar hasta 24 h antes. Tolerancia de llegada: 10 minutos.</p>
        </aside>
      </div>
    </main>
  );
}

function Campo({ etiqueta, error, children }: { etiqueta: string; error?: string; children: React.ReactNode }) {
  return (
    <label className={`campo ${error ? "con-error" : ""}`}>
      <span>{etiqueta}</span>
      {children}
      {error && <small className="error">{error}</small>}
    </label>
  );
}

export function Confirmacion({ turno }: { turno: Turno }) {
  const s = servicioPorId(turno.servicioId)!, p = profesionalPorId(turno.profesionalId)!;
  return (
    <main className="pagina-reserva">
      <div className="contenedor confirmacion">
        <div className="sello"><Icono n="check" t={34} /></div>
        <h1>¡Listo, {turno.cliente.nombre.split(" ")[0]}! Tu turno está confirmado</h1>
        <p className="texto-grande">Te esperamos el <b>{fechaLarga(turno.fecha)}</b> a las <b>{turno.inicio} h</b>.</p>
        <p className="ayuda">Tolerancia de llegada: 10 minutos.</p>
        <div className="ticket">
          <div className="ticket-codigo"><small>Código de reserva</small><b>{turno.codigo}</b></div>
          <dl>
            <div><dt>Servicio</dt><dd>{s.nombre}</dd></div>
            <div><dt>Te atiende</dt><dd>{p.nombre}</dd></div>
            <div><dt>Fecha</dt><dd>{fechaCorta(turno.fecha)} · {turno.inicio} a {turno.fin} h</dd></div>
            <div><dt>Total</dt><dd>{precio(s.precio)}</dd></div>
          </dl>
        </div>
        <div className="acciones-confirmacion">
          <a className="btn btn-principal" href={linkGoogleCalendar(turno)} target="_blank" rel="noopener"><Icono n="calendario" /> Agregar a Google Calendar</a>
          <button className="btn btn-linea" onClick={() => descargarICS(turno)}><Icono n="descarga" /> Descargar .ics</button>
          {getConfig().avisos.whatsappAvisos && NEGOCIO.whatsapp && <a className="btn btn-linea" href={linkAvisoWhatsApp(turno)} target="_blank" rel="noopener"><Icono n="whatsapp" /> Avisar a la peluquería por WhatsApp</a>}
        </div>
        <p className="ayuda">Guardá el código: con él (o con tu teléfono) podés <Link to="/mis-turnos">ver o cancelar tu turno</Link>.</p>
      </div>
    </main>
  );
}
