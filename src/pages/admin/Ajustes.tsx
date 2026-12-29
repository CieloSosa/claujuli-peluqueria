import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cobroMP, getConfig, guardarConfig, restaurarConfig, subirFoto, useConfig } from "../../lib/config";
import { supabase } from "../../lib/supabase";
import { esFotoDeRelleno } from "../../data/negocio";
import { cambiarClave } from "../../lib/acceso";
import { nombreDiaN, precio } from "../../lib/fechas";
import type { Horario, Negocio, Profesional, Servicio } from "../../lib/tipos";
import Icono from "../../components/Icono";

const Cabeza = ({ titulo, texto }: { titulo: string; texto?: string }) => (
  <div className="admin-cabeza"><div><h1>{titulo}</h1>{texto && <p className="ayuda">{texto}</p>}</div><span className="guardado"><Icono n="check" t={15} /> Los cambios se guardan solos</span></div>
);
const slug = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
const nuevoId = (base: string, usados: string[]) => { let id = slug(base), n = 2; while (usados.includes(id)) id = `${slug(base)}-${n++}`; return id; };

/** Tarjeta que se abre y se cierra: en el celular arranca cerrada para encontrar cada cosa sin bajar y bajar. */
function Plegable({ titulo, resumen, children }: { titulo: string; resumen?: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(() => typeof window === "undefined" || !window.matchMedia("(max-width: 900px)").matches);
  return (
    <section className={`tarjeta-admin plegable ${abierto ? "abierta" : ""}`}>
      <button type="button" className="plegable-cabeza" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}>
        <span><b>{titulo}</b>{resumen && <small>{resumen}</small>}</span>
        <i aria-hidden="true">{abierto ? "−" : "+"}</i>
      </button>
      {abierto && <div className="plegable-cuerpo">{children}</div>}
    </section>
  );
}

/** Selector de foto: sube un archivo (se achica solo) o se pega un link. */
function CampoFoto({ valor, onCambio, ancho = 1400, etiqueta = "Foto" }: { valor: string; onCambio: (v: string) => void; ancho?: number; etiqueta?: string }) {
  const [error, setError] = useState("");
  const subir = async (f?: File) => {
    if (!f) return;
    setError("Subiendo…");
    try { onCambio(await subirFoto(f, ancho)); setError(""); } catch (e) { setError(e instanceof Error ? "No se pudo subir: " + e.message : "No se pudo leer esa imagen."); }
  };
  return (
    <div className="foto-edicion">
      <div className={`foto-mini ${valor ? "" : "vacia"}`} style={valor ? { backgroundImage: `url(${valor})` } : undefined}>{!valor && "Sin foto"}</div>
      <div style={{ display: "grid", gap: 8, flex: 1, minWidth: 0 }}>
        <label className="btn btn-linea btn-chico" style={{ width: "fit-content" }}>
          <Icono n="descarga" t={15} /> Subir {etiqueta.toLowerCase()}
          <input type="file" accept="image/*" hidden onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <input placeholder="…o pegá un link de imagen" value={valor.startsWith("data:") ? "" : valor} onChange={(e) => onCambio(e.target.value)}
          style={{ padding: "8px 12px", borderRadius: 10, border: "1.5px solid var(--linea)" }} />
        {valor && <button type="button" className="enlace-boton" style={{ width: "fit-content" }} onClick={() => onCambio("")}>Quitar foto</button>}
        {error && <small className="error">{error}</small>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Puesta a punto: qué falta cargar para publicar                     */
/* ------------------------------------------------------------------ */
export function PuestaAPunto() {
  const c = useConfig();
  const n = c.negocio;
  const items: { ok: boolean; texto: string; a: string }[] = [
    { ok: c.servicios.filter((s) => s.activo).every((s) => s.precio > 0), texto: "Cargar el precio de cada servicio (los que están en $0 se muestran como “Consultar”)", a: "/admin/servicios" },
    { ok: !!n.instagram, texto: "Cargar el Instagram de la peluquería", a: "/admin/negocio" },
    { ok: !!n.email, texto: "Cargar un mail de contacto", a: "/admin/negocio" },
    { ok: false, texto: "Configurar y probar los avisos de turnos al Gmail de Claudia", a: "/admin/avisos" },
    { ok: !esFotoDeRelleno(n.fotos.hero) && !n.fotos.galeria.some(esFotoDeRelleno), texto: "Reemplazar las fotos de relleno por fotos reales del local y los trabajos", a: "/admin/fotos" },
    { ok: c.profesionales.every((p) => !!p.foto), texto: "Subir la foto de cada profesional (opcional)", a: "/admin/equipo" },
    { ok: false, texto: "Confirmar los horarios de atención y de cada profesional (hoy son provisorios)", a: "/admin/equipo" },
    { ok: c.resenas.length > 0, texto: "Agregar reseñas de clientas (opcional; la sección se oculta si no hay)", a: "/admin/negocio" },
  ];
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Puesta a punto" texto="Lo que falta para dejar el sitio listo para publicar." />
      <ul className="checklist">
        {items.map((i) => (
          <li key={i.texto} className={i.ok ? "ok" : ""}>
            <span className="punto">{i.ok ? "✓" : "!"}</span><span>{i.texto}</span>
            {!i.ok && <Link className="enlace" to={i.a}>Ir <Icono n="flecha" t={14} /></Link>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Servicios y precios                                                */
/* ------------------------------------------------------------------ */
export function ServiciosAdmin() {
  const { servicios, profesionales } = useConfig();
  const set = (id: string, cambios: Partial<Servicio>) => guardarConfig({ servicios: servicios.map((s) => (s.id === id ? { ...s, ...cambios } : s)) });
  const agregar = () => {
    const id = nuevoId("servicio", servicios.map((s) => s.id));
    guardarConfig({ servicios: [...servicios, { id, nombre: "Servicio nuevo", categoria: "Cabello", duracion: 60, precio: 0, descripcion: "", imagen: "", profesionales: profesionales.map((p) => p.id), activo: true }] });
  };
  const mover = (i: number, d: number) => {
    const a = [...servicios]; const j = i + d; if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; guardarConfig({ servicios: a });
  };
  const categorias = Array.from(new Set(servicios.map((s) => s.categoria)));
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Servicios y precios" texto="Precio en 0 = se muestra “Consultar”. Para una promo, escribí una etiqueta (ej. “Promo”). Desactivá un servicio para ocultarlo sin borrarlo." />
      <datalist id="categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="lista-edicion">
        {servicios.map((s, i) => (
          <div key={s.id} className={`item-edicion ${s.activo ? "" : "apagado"}`}>
            <div className="item-cabeza">
              <label className="interruptor"><input type="checkbox" checked={s.activo} onChange={(e) => set(s.id, { activo: e.target.checked })} /> {s.activo ? "Visible" : "Oculto"}</label>
              <div className="acciones-fila">
                <button className="btn btn-linea btn-chico" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
                <button className="btn btn-linea btn-chico" onClick={() => mover(i, 1)} disabled={i === servicios.length - 1} aria-label="Bajar">↓</button>
                <button className="btn btn-peligro btn-chico" onClick={() => { if (confirm(`¿Borrar “${s.nombre}”? Los turnos viejos de este servicio quedan sin nombre.`)) guardarConfig({ servicios: servicios.filter((x) => x.id !== s.id) }); }}>Borrar</button>
              </div>
            </div>
            <div className="fila-serv">
              <label className="campo"><span>Nombre</span><input value={s.nombre} onChange={(e) => set(s.id, { nombre: e.target.value })} /></label>
              <label className="campo"><span>Categoría</span><input list="categorias" value={s.categoria} onChange={(e) => set(s.id, { categoria: e.target.value })} /></label>
              <label className="campo"><span>Precio ($)</span><input type="number" min={0} step={500} value={s.precio} onChange={(e) => set(s.id, { precio: Math.max(0, Number(e.target.value)) })} /></label>
              <label className="campo"><span>Duración (min)</span><input type="number" min={0} step={15} value={s.duracion} onChange={(e) => set(s.id, { duracion: Math.max(0, Number(e.target.value)) })} /><small className="ayuda">0 = no se muestra el tiempo (en la agenda se reservan 30 min)</small></label>
            </div>
            <div className="fila-2">
              <label className="campo"><span>Descripción</span><input value={s.descripcion} onChange={(e) => set(s.id, { descripcion: e.target.value })} /></label>
              <label className="campo"><span>Etiqueta de promo (opcional)</span><input value={s.promo ?? ""} placeholder="Promo" onChange={(e) => set(s.id, { promo: e.target.value || undefined })} /></label>
            </div>
            <div>
              <span style={{ fontSize: ".86rem", fontWeight: 600 }}>Lo realizan</span>
              <div className="chips-prof" style={{ marginTop: 6 }}>
                {profesionales.map((p) => (
                  <label key={p.id} className="chip-check"><input type="checkbox" checked={s.profesionales.includes(p.id)}
                    onChange={(e) => set(s.id, { profesionales: e.target.checked ? [...s.profesionales, p.id] : s.profesionales.filter((x) => x !== p.id) })} /> {p.nombre}</label>
                ))}
              </div>
            </div>
            <CampoFoto valor={s.imagen} onCambio={(v) => set(s.id, { imagen: v })} ancho={800} />
            <small className="ayuda">Se muestra como: <b>{s.nombre}</b> · {precio(s.precio)}</small>
          </div>
        ))}
      </div>
      <button className="btn btn-principal" style={{ marginTop: 16 }} onClick={agregar}><Icono n="mas" /> Agregar servicio</button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Equipo y horarios                                                  */
/* ------------------------------------------------------------------ */
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
function EditorHorario({ horario, onCambio }: { horario: Horario; onCambio: (h: Horario) => void }) {
  const setDia = (d: number, f: [string, string][] | undefined) => {
    const h = { ...horario }; if (!f || !f.length) delete h[d]; else h[d] = f; onCambio(h);
  };
  return (
    <div>
      {ORDEN_DIAS.map((d) => {
        const f = horario[d] ?? [];
        return (
          <div key={d} className="horario-dia">
            <label className="interruptor"><input type="checkbox" checked={f.length > 0} onChange={(e) => setDia(d, e.target.checked ? [["09:00", "13:00"], ["15:00", "19:00"]] : undefined)} /> <span style={{ textTransform: "capitalize" }}>{nombreDiaN(d)}</span></label>
            <div className="franjas">
              {f.length === 0 && <span className="ayuda">No atiende</span>}
              {f.map((fr, i) => (
                <span key={i} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <input type="time" value={fr[0]} onChange={(e) => setDia(d, f.map((x, k) => (k === i ? [e.target.value, x[1]] : x)))} />–
                  <input type="time" value={fr[1]} onChange={(e) => setDia(d, f.map((x, k) => (k === i ? [x[0], e.target.value] : x)))} />
                  <button type="button" className="enlace-boton" onClick={() => setDia(d, f.filter((_, k) => k !== i))} aria-label="Quitar franja">✕</button>
                </span>
              ))}
              {f.length > 0 && f.length < 3 && <button type="button" className="enlace-boton" onClick={() => setDia(d, [...f, ["15:00", "19:00"]])}>+ franja</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EquipoAdmin() {
  const { profesionales, servicios } = useConfig();
  const set = (id: string, c: Partial<Profesional>) => guardarConfig({ profesionales: profesionales.map((p) => (p.id === id ? { ...p, ...c } : p)) });
  const agregar = () => guardarConfig({ profesionales: [...profesionales, { id: nuevoId("profesional", profesionales.map((p) => p.id)), nombre: "Nueva profesional", rol: "Peluquera", bio: "", foto: "", color: "#1d6fa5", horario: {} }] });
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Equipo y horarios" texto="El horario de cada persona define qué turnos se ofrecen online. Los horarios actuales son provisorios: confirmalos." />
      <div className="lista-edicion">
        {profesionales.map((p) => (
          <div key={p.id} className="item-edicion">
            <div className="item-cabeza"><b>{p.nombre}{p.visible === false && " · oculta en el sitio"}{p.reservable === false && " · sin reservas online"}</b>
              <button className="btn btn-peligro btn-chico" disabled={profesionales.length <= 1} onClick={() => { if (confirm(`¿Borrar a ${p.nombre}? Sus turnos quedan sin profesional.`)) guardarConfig({ profesionales: profesionales.filter((x) => x.id !== p.id), servicios: servicios.map((s) => ({ ...s, profesionales: s.profesionales.filter((x) => x !== p.id) })) }); }}>Borrar</button></div>
            <div className="fila-3">
              <label className="campo"><span>Nombre</span><input value={p.nombre} onChange={(e) => set(p.id, { nombre: e.target.value })} /></label>
              <label className="campo"><span>Rol</span><input value={p.rol} onChange={(e) => set(p.id, { rol: e.target.value })} /></label>
              <label className="campo"><span>Color en la agenda</span><input type="color" value={p.color} onChange={(e) => set(p.id, { color: e.target.value })} style={{ height: 46, padding: 4 }} /></label>
            </div>
            <div className="acciones-fila">
              <label className="interruptor"><input type="checkbox" checked={p.visible !== false} onChange={(e) => set(p.id, { visible: e.target.checked })} /> Mostrar en la sección “Equipo” del sitio</label>
              <label className="interruptor"><input type="checkbox" checked={p.reservable !== false} onChange={(e) => set(p.id, { reservable: e.target.checked })} /> Se puede elegir al reservar online</label>
            </div>
            <label className="campo"><span>Presentación (opcional)</span><input value={p.bio} onChange={(e) => set(p.id, { bio: e.target.value })} /></label>
            <CampoFoto valor={p.foto} onCambio={(v) => set(p.id, { foto: v })} ancho={700} />
            <h3 style={{ fontSize: "1.05rem", marginTop: 6 }}>Días y horarios de atención</h3>
            <EditorHorario horario={p.horario} onCambio={(h) => set(p.id, { horario: h })} />
          </div>
        ))}
      </div>
      <button className="btn btn-principal" style={{ marginTop: 16 }} onClick={agregar}><Icono n="mas" /> Agregar profesional</button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Fotos                                                              */
/* ------------------------------------------------------------------ */
export function FotosAdmin() {
  const { negocio: n } = useConfig();
  const setFotos = (f: Partial<Negocio["fotos"]>) => guardarConfig({ negocio: { ...n, fotos: { ...n.fotos, ...f } } });
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Fotos del sitio" texto="Las fotos actuales son de relleno. Subí fotos reales; se achican solas para que el sitio cargue rápido." />
      <div className="tarjeta-admin"><h3>Portada</h3><CampoFoto valor={n.fotos.hero} onCambio={(v) => setFotos({ hero: v })} ancho={1800} etiqueta="Foto de portada" />
        <p className="ayuda" style={{ marginTop: 8 }}>Ideal: horizontal, con buena luz. Ej.: el frente del local.</p></div>
      <div className="tarjeta-admin"><h3>Sección “El estudio”</h3><CampoFoto valor={n.fotos.nosotros} onCambio={(v) => setFotos({ nosotros: v })} ancho={1100} /></div>
      <div className="tarjeta-admin"><h3>Galería de trabajos</h3>
        <div className="galeria-edicion">
          {n.fotos.galeria.map((f, i) => (
            <div key={i} style={{ display: "grid", gap: 6 }}>
              <div className="foto-mini" style={{ backgroundImage: `url(${f})` }} />
              <button className="btn btn-peligro btn-chico" onClick={() => setFotos({ galeria: n.fotos.galeria.filter((_, k) => k !== i) })}>Quitar</button>
            </div>
          ))}
          <label className="btn btn-linea" style={{ height: 110, flexDirection: "column", borderStyle: "dashed" }}>
            <Icono n="mas" /> Agregar fotos
            <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
              const nuevas: string[] = [];
              for (const f of Array.from(e.target.files ?? [])) { try { nuevas.push(await subirFoto(f, 900)); } catch (err) { alert("No se pudo subir una foto: " + (err instanceof Error ? err.message : "")); } }
              if (nuevas.length) setFotos({ galeria: [...n.fotos.galeria, ...nuevas] });
              e.target.value = "";
            }} />
          </label>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Datos del negocio, links, anuncio y reseñas                        */
/* ------------------------------------------------------------------ */
export function NegocioAdmin() {
  const { negocio: n, resenas } = useConfig();
  const set = (c: Partial<Negocio>) => guardarConfig({ negocio: { ...n, ...c } });
  const T = ({ k, etiqueta, ayuda, ...r }: { k: keyof Negocio; etiqueta: string; ayuda?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="campo"><span>{etiqueta}</span>
      <input {...r} value={String(n[k] ?? "")} onChange={(e) => set({ [k]: e.target.value } as Partial<Negocio>)} />{ayuda && <small className="ayuda">{ayuda}</small>}</label>
  );
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Datos y links" texto="Lo que aparece en el sitio: nombre, contacto, redes, horarios y avisos." />
      <Plegable titulo="Marca" resumen="Nombre, frase de portada y descripción">
        <div className="fila-3"><T k="prefijo" etiqueta="Antes del nombre" /><T k="nombre" etiqueta="Nombre" /><T k="bajada" etiqueta="Bajada" /></div>
        <div className="fila-2" style={{ marginTop: 12 }}><T k="slogan" etiqueta="Frase de portada" /><T k="avisoSinTurno" etiqueta="Aviso de atención sin turno" ayuda="Vacío = no se muestra." /></div>
        <label className="campo" style={{ marginTop: 12 }}><span>Descripción</span><textarea rows={3} value={n.descripcion} onChange={(e) => set({ descripcion: e.target.value })} /></label>
        <div style={{ marginTop: 12 }}><T k="anuncio" etiqueta="Franja de anuncio (promos, feriados…)" ayuda="Aparece arriba de todo el sitio. Vacío = no se muestra." /></div>
      </Plegable>
      <Plegable titulo="Contacto y links" resumen="Teléfono, WhatsApp, redes y mail">
        <div className="fila-2"><T k="telefono" etiqueta="Teléfono (como se muestra)" /><T k="whatsapp" etiqueta="WhatsApp (solo números, con 54 9)" ayuda="Ej.: 5491161718772" inputMode="numeric" /></div>
        <div className="fila-2" style={{ marginTop: 12 }}><T k="instagram" etiqueta="Instagram" ayuda="@usuario o link completo" /><T k="facebook" etiqueta="Facebook (link)" /></div>
        <div style={{ marginTop: 12 }}><T k="email" etiqueta="Mail de contacto (público)" type="email" /></div>
      </Plegable>
      <Plegable titulo="Ubicación" resumen="Dirección y mapa">
        <T k="direccion" etiqueta="Dirección" /><div className="fila-2" style={{ marginTop: 12 }}><T k="barrio" etiqueta="Zona (texto corto)" />
          <div className="fila-2">
            <label className="campo"><span>Latitud</span><input type="number" step="any" value={n.mapa.lat} onChange={(e) => set({ mapa: { ...n.mapa, lat: Number(e.target.value) } })} /></label>
            <label className="campo"><span>Longitud</span><input type="number" step="any" value={n.mapa.lng} onChange={(e) => set({ mapa: { ...n.mapa, lng: Number(e.target.value) } })} /></label>
          </div></div>
        <div style={{ marginTop: 12 }}><T k="linkMapa" etiqueta="Link de Google Maps del local (recomendado)" ayuda="En Google Maps: buscá el local → Compartir → Copiar link. Al tocar el mapa se abre ahí." /></div>
        <p className="ayuda" style={{ marginTop: 8 }}>Para el mapa: en Google Maps, clic derecho sobre el local → se copian latitud y longitud.</p>
      </Plegable>
      <Plegable titulo="Horarios que se muestran" resumen="Texto de días y horas">
        {n.horarios.map((h, i) => (
          <div key={i} className="fila-horario">
            <input value={h.dias} placeholder="Martes a sábados" onChange={(e) => set({ horarios: n.horarios.map((x, k) => (k === i ? { ...x, dias: e.target.value } : x)) })} style={{ padding: 10, borderRadius: 10, border: "1.5px solid var(--linea)" }} />
            <input value={h.horas} placeholder="9 a 19 h" onChange={(e) => set({ horarios: n.horarios.map((x, k) => (k === i ? { ...x, horas: e.target.value } : x)) })} style={{ padding: 10, borderRadius: 10, border: "1.5px solid var(--linea)" }} />
            <button className="btn btn-peligro btn-chico" onClick={() => set({ horarios: n.horarios.filter((_, k) => k !== i) })}>✕</button>
          </div>
        ))}
        <button className="btn btn-linea btn-chico" onClick={() => set({ horarios: [...n.horarios, { dias: "", horas: "" }] })}><Icono n="mas" t={15} /> Agregar línea</button>
        <p className="ayuda" style={{ marginTop: 8 }}>Es solo el texto informativo. Los turnos online se calculan con los horarios de “Equipo y horarios”.</p>
      </Plegable>
      <Plegable titulo="Reservas online" resumen="Anticipación y días de reserva">
        <div className="fila-2">
          <label className="campo"><span>Anticipación mínima (minutos)</span><input type="number" min={0} step={15} value={n.anticipacionMin} onChange={(e) => set({ anticipacionMin: Number(e.target.value) })} /></label>
          <label className="campo"><span>Días hacia adelante que se puede reservar</span><input type="number" min={1} max={90} value={n.diasReserva} onChange={(e) => set({ diasReserva: Number(e.target.value) })} /></label>
        </div>
      </Plegable>
      <SenaAdmin n={n} set={set} />
      <Plegable titulo="Reseñas de clientas" resumen="Opiniones que se muestran">
        <p className="ayuda" style={{ marginBottom: 10 }}>Cargá solo reseñas reales. Si no hay ninguna, la sección no se muestra.</p>
        {resenas.map((r, i) => (
          <div key={i} className="item-edicion" style={{ marginBottom: 10 }}>
            <div className="fila-2 fila-2-1">
              <label className="campo"><span>Nombre</span><input value={r.nombre} onChange={(e) => guardarConfig({ resenas: resenas.map((x, k) => (k === i ? { ...x, nombre: e.target.value } : x)) })} /></label>
              <label className="campo"><span>Estrellas</span><select value={r.estrellas} onChange={(e) => guardarConfig({ resenas: resenas.map((x, k) => (k === i ? { ...x, estrellas: Number(e.target.value) } : x)) })}>{[5, 4, 3].map((n2) => <option key={n2}>{n2}</option>)}</select></label>
            </div>
            <label className="campo"><span>Texto</span><textarea rows={2} value={r.texto} onChange={(e) => guardarConfig({ resenas: resenas.map((x, k) => (k === i ? { ...x, texto: e.target.value } : x)) })} /></label>
            <button className="btn btn-peligro btn-chico" style={{ width: "fit-content" }} onClick={() => guardarConfig({ resenas: resenas.filter((_, k) => k !== i) })}>Borrar reseña</button>
          </div>
        ))}
        <button className="btn btn-linea btn-chico" onClick={() => guardarConfig({ resenas: [...resenas, { nombre: "", texto: "", estrellas: 5 }] })}><Icono n="mas" t={15} /> Agregar reseña</button>
      </Plegable>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Avisos de turnos                                                   */
/* ------------------------------------------------------------------ */
export function AvisosAdmin() {
  const { avisos: a } = useConfig();
  const [p, setP] = useState({ webhook_url: "", email_destino: "", token: "" });
  const [cargado, setCargado] = useState(false);
  const [estado, setEstado] = useState("");
  useEffect(() => {
    supabase?.from("ajustes_privados").select("webhook_url,email_destino,token").eq("id", 1).single().then(({ data }) => { if (data) setP(data); setCargado(true); });
  }, []);
  const guardarPriv = (c: Partial<typeof p>) => {
    const n = { ...p, ...c }; setP(n);
    void supabase?.from("ajustes_privados").update({ webhook_url: n.webhook_url, email_destino: n.email_destino }).eq("id", 1).then(({ error }) => setEstado(error ? "No se pudo guardar: " + error.message : ""));
  };
  const probar = async () => {
    setEstado("Enviando…");
    const { error } = await supabase!.rpc("aviso_de_prueba");
    setEstado(error ? "Error: " + error.message : p.webhook_url ? "Enviado. Revisá el Gmail (puede tardar un minuto)." : "Falta cargar el link del flujo de avisos.");
  };
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Avisos de turnos" texto="Cuando alguien reserva online, le llega un mail a Claudia automáticamente." />
      <div className="tarjeta-admin"><h3>Por mail (Gmail)</h3>
        <label className="campo"><span>Gmail que recibe los turnos nuevos</span><input type="email" disabled={!cargado} value={p.email_destino} placeholder="claudia@gmail.com" onChange={(e) => guardarPriv({ email_destino: e.target.value })} /></label>
        <label className="campo" style={{ marginTop: 12 }}><span>Link del script de avisos (Google Apps Script)</span><input disabled={!cargado} value={p.webhook_url} placeholder="https://script.google.com/macros/s/…/exec" onChange={(e) => guardarPriv({ webhook_url: e.target.value })} />
          <small className="ayuda">Lo manda la base de datos cada vez que entra un turno web. Estos dos datos son privados: no se publican en el sitio.</small></label>
        <div className="acciones-fila" style={{ marginTop: 12 }}><button className="btn btn-linea" onClick={probar}>Mandar aviso de prueba</button>{estado && <span className="ayuda">{estado}</span>}</div>
      </div>
      <div className="tarjeta-admin"><h3>Por WhatsApp</h3>
        <label className="interruptor"><input type="checkbox" checked={a.whatsappAvisos} onChange={(e) => guardarConfig({ avisos: { ...a, whatsappAvisos: e.target.checked } })} /> Al terminar de reservar, ofrecer a la clienta “Avisar a la peluquería por WhatsApp” con el turno ya escrito</label>
        <p className="ayuda" style={{ marginTop: 8 }}>Usa el WhatsApp cargado en “Datos y links”. Es un respaldo que no depende de ningún servicio.</p>
      </div>
    </div>
  );
}

function SenaAdmin({ n, set }: { n: Negocio; set: (c: Partial<Negocio>) => void }) {
  const sena = n.sena ?? { activa: false, monto: 10000 };
  const cambiar = (c: Partial<NonNullable<Negocio["sena"]>>) => set({ sena: { ...sena, ...c } });
  const [mp, setMp] = useState<boolean | null>(null);
  useEffect(() => {
    const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    if (!base) return;
    fetch(`${base}/functions/v1/pago`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "estado" }) })
      .then((r) => r.json()).then((d) => setMp(!!d.configurado)).catch(() => setMp(false));
  }, []);
  const usaMP = sena.mp !== false, usaTransf = sena.transferencia !== false;
  const sinMetodo = !(usaMP && mp) && !(usaTransf && !!sena.alias);
  return (
    <Plegable titulo="Seña para reservar" resumen="Monto, Mercado Pago y transferencia">
      <label className="interruptor" style={{ margin: "6px 0 10px" }}><input type="checkbox" checked={sena.activa} disabled={sinMetodo && !sena.activa} onChange={(e) => cambiar({ activa: e.target.checked })} /> Pedir seña para reservar online (obligatoria)</label>
      {sinMetodo && <p className="ayuda">Para activarla, conectá Mercado Pago o cargá el alias de transferencia.</p>}
      <label className="campo"><span>Monto de la seña ($)</span><input type="number" min={1000} step={500} value={sena.monto} onChange={(e) => cambiar({ monto: Math.max(0, Number(e.target.value)) })} /></label>
      <h4 style={{ margin: "16px 0 6px" }}>Mercado Pago (automático, con comisión)</h4>
      <CampoPorcentaje valor={sena.recargoMp ?? 0} alCambiar={(v) => cambiar({ recargoMp: v })} />
      <p className="ayuda">Ojo: el porcentaje que muestra Mercado Pago (por ejemplo 6,60 %) suele no incluir el IVA, que se suma aparte (21 % sobre esa comisión). Lo que te llega de verdad es menos: 6,60 % × 1,21 = 7,99 %. Para saber el tuyo, mirá un cobro real: restá lo que te llegó a lo que pagó la clienta y dividí por lo que pagó.</p>
      <p className="ayuda">{(sena.recargoMp ?? 0) > 0 ? `Con Mercado Pago la clienta paga ${precio(cobroMP(sena.monto, sena.recargoMp))} (seña ${precio(sena.monto)} + ${precio(cobroMP(sena.monto, sena.recargoMp) - sena.monto)} de comisión), así a vos te llegan ${precio(sena.monto)} limpios. Por transferencia paga solo ${precio(sena.monto)}.` : "En 0, la comisión de Mercado Pago la absorbés vos. Poné lo que realmente te descuenta Mercado Pago, con IVA incluido."}</p>
      <p className="ayuda">Estado: {mp === null ? "verificando…" : mp ? "conectado ✓" : "NO conectado (falta cargar el token en Supabase)."}</p>
      <label className="interruptor"><input type="checkbox" checked={usaMP} onChange={(e) => cambiar({ mp: e.target.checked })} /> Ofrecer pago con Mercado Pago (tarjeta o dinero en cuenta)</label>
      <h4 style={{ margin: "16px 0 6px" }}>Transferencia (sin comisión, la confirmás vos)</h4>
      <label className="interruptor"><input type="checkbox" checked={usaTransf} onChange={(e) => cambiar({ transferencia: e.target.checked })} /> Ofrecer transferencia</label>
      <div className="fila-2" style={{ marginTop: 8 }}>
        <label className="campo"><span>Alias o CBU/CVU</span><input value={sena.alias ?? ""} placeholder="claudia.peluqueria" onChange={(e) => cambiar({ alias: e.target.value.trim() })} /></label>
        <label className="campo"><span>Titular (opcional)</span><input value={sena.titular ?? ""} placeholder="Claudia …" onChange={(e) => cambiar({ titular: e.target.value })} /></label>
      </div>
      <p className="ayuda">Si usás el alias de tu cuenta de Mercado Pago, la transferencia llega al instante y sin comisión. Cuando llega, en la agenda tocás “Seña recibida”. Con Mercado Pago la clienta tiene 15 minutos; con transferencia, 60.</p>
    </Plegable>
  );
}

/* ------------------------------------------------------------------ */
/*  Integraciones: API REST + MCP con claves                           */
/* ------------------------------------------------------------------ */
interface ClaveApi { id: string; nombre: string; prefijo: string; scopes: string[]; activa: boolean; creada_en: string; ultimo_uso: string | null }
const NIVELES = [
  { v: "lectura", t: "Solo lectura", d: "Ver servicios, precios, horarios libres y turnos." },
  { v: "turnos", t: "Turnos", d: "Lo anterior + reservar, cambiar estado y bloquear horarios." },
  { v: "admin", t: "Todo", d: "Lo anterior + cambiar precios, servicios, equipo y datos." },
];
const sha256 = async (t: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((x) => x.toString(16).padStart(2, "0")).join("");

export function IntegracionesAdmin() {
  const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gestion`;
  const [claves, setClaves] = useState<ClaveApi[]>([]);
  const [nombre, setNombre] = useState(""); const [nivel, setNivel] = useState("turnos");
  const [nueva, setNueva] = useState(""); const [msg, setMsg] = useState("");
  const cargar = () => { void supabase?.from("api_keys").select("id,nombre,prefijo,scopes,activa,creada_en,ultimo_uso").order("creada_en", { ascending: false }).then(({ data }) => setClaves((data as ClaveApi[]) ?? [])); };
  useEffect(cargar, []);
  const copiar = (t: string) => { void navigator.clipboard?.writeText(t).then(() => setMsg("Copiado.")).catch(() => setMsg("No se pudo copiar: seleccionalo a mano.")); };
  const crear = async () => {
    if (!nombre.trim()) { setMsg("Ponele un nombre (por ejemplo “Agente de WhatsApp”)."); return; }
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const clave = "cj_" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
    const { error } = await supabase!.from("api_keys").insert({ nombre: nombre.trim(), prefijo: clave.slice(0, 9), hash: await sha256(clave), scopes: [nivel] });
    if (error) { setMsg("No se pudo crear: " + error.message); return; }
    setNueva(clave); setNombre(""); setMsg(""); cargar();
  };
  const cambiar = (c: ClaveApi, activa: boolean) => { void supabase!.from("api_keys").update({ activa }).eq("id", c.id).then(cargar); };
  const borrar = (c: ClaveApi) => { if (confirm(`¿Borrar la clave “${c.nombre}”? Lo que la use deja de funcionar.`)) void supabase!.from("api_keys").delete().eq("id", c.id).then(cargar); };
  const K = nueva || "TU_CLAVE";
  const mcpJson = JSON.stringify({ mcpServers: { "peluqueria-clau-juli": { type: "http", url: `${base}/mcp`, headers: { Authorization: `Bearer ${K}` } } } }, null, 2);
  const curl = `curl -H "Authorization: Bearer ${K}" "${base}/v1/turnos"`;
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Integraciones (API y MCP)" texto="Para que un agente de WhatsApp, Claude, ChatGPT, Gemini, n8n, etc. pueda ver y gestionar turnos, precios y horarios." />
      <div className="tarjeta-admin"><h3>1 · Crear una clave</h3>
        <p className="ayuda">Una clave por cada herramienta, así podés apagar una sin tocar las demás. Elegí el nivel con cuidado.</p>
        <label className="campo"><span>Nombre</span><input value={nombre} placeholder="Agente de WhatsApp" onChange={(e) => setNombre(e.target.value)} /></label>
        <div style={{ display: "grid", gap: 6, margin: "10px 0" }}>
          {NIVELES.map((n) => <label key={n.v} className="interruptor"><input type="radio" name="nivel" checked={nivel === n.v} onChange={() => setNivel(n.v)} /> <b>{n.t}</b> — {n.d}</label>)}
        </div>
        <button className="btn btn-principal" onClick={crear}>Crear clave</button> {msg && <span className="ayuda">{msg}</span>}
        {nueva && <div className="aviso-ok" style={{ marginTop: 12 }}><b>Copiá la clave ahora: no se vuelve a mostrar.</b>
          <pre style={{ overflowX: "auto", margin: "8px 0" }}>{nueva}</pre><button className="btn btn-linea btn-chico" onClick={() => copiar(nueva)}>Copiar clave</button></div>}
      </div>
      <div className="tarjeta-admin"><h3>Claves</h3>
        {claves.length === 0 && <p className="ayuda">Todavía no creaste ninguna.</p>}
        {claves.map((c) => (
          <div key={c.id} className="item-cabeza" style={{ padding: "8px 0", borderTop: "1px solid var(--linea)" }}>
            <span><b>{c.nombre}</b> · {c.prefijo}… · {NIVELES.find((n) => n.v === c.scopes[0])?.t}{!c.activa && " · APAGADA"}<br /><small className="ayuda">{c.ultimo_uso ? "Último uso: " + new Date(c.ultimo_uso).toLocaleString("es-AR") : "Sin usar"}</small></span>
            <span className="acciones-fila"><button className="btn btn-linea btn-chico" onClick={() => cambiar(c, !c.activa)}>{c.activa ? "Apagar" : "Encender"}</button><button className="btn btn-peligro btn-chico" onClick={() => borrar(c)}>Borrar</button></span>
          </div>))}
      </div>
      <div className="tarjeta-admin"><h3>2 · Conectar</h3>
        <p className="ayuda"><b>MCP</b> (Claude, Cursor, y cualquier cliente MCP con HTTP): pegá esto en su configuración.</p>
        <pre style={{ overflowX: "auto", fontSize: 12 }}>{mcpJson}</pre><button className="btn btn-linea btn-chico" onClick={() => copiar(mcpJson)}>Copiar</button>
        <p className="ayuda" style={{ marginTop: 14 }}><b>API REST</b> (n8n, agentes de WhatsApp, ChatGPT con Acciones, Gemini, scripts): enviá la clave como <code>Authorization: Bearer …</code>.</p>
        <pre style={{ overflowX: "auto", fontSize: 12 }}>{curl}</pre><button className="btn btn-linea btn-chico" onClick={() => copiar(curl)}>Copiar</button>
        <p className="ayuda" style={{ marginTop: 14 }}>Descripción completa (OpenAPI, para importar en ChatGPT Actions u otras): <code>{base}/v1/openapi.json</code></p>
        <button className="btn btn-linea btn-chico" onClick={() => copiar(`${base}/v1/openapi.json`)}>Copiar link OpenAPI</button>
        <p className="ayuda" style={{ marginTop: 14 }}>Si una herramienta no deja poner cabeceras, usá el link con la clave al final (<code>…/mcp?key=TU_CLAVE</code>). Es menos seguro: la clave queda en el link.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Seguridad y respaldo                                               */
/* ------------------------------------------------------------------ */
export function SeguridadAdmin() {
  const [nueva, setNueva] = useState(""); const [msg, setMsg] = useState("");
  return (
    <div className="admin-pagina">
      <Cabeza titulo="Seguridad y respaldo" />
      <form className="tarjeta-admin" onSubmit={async (e) => {
        e.preventDefault();
        if (nueva.length < 6) return setMsg("La contraseña necesita al menos 6 caracteres.");
        setMsg((await cambiarClave(nueva)) || "Contraseña cambiada."); setNueva("");
      }}>
        <h3>Cambiar contraseña</h3>
        <label className="campo"><span>Contraseña nueva</span><input type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></label>
        <div className="acciones-fila" style={{ marginTop: 12 }}><button className="btn btn-principal" type="submit">Cambiar contraseña</button>{msg && <span className="ayuda">{msg}</span>}</div>
      </form>
      <div className="tarjeta-admin"><h3>Respaldo de la configuración</h3>
        <p className="ayuda" style={{ marginBottom: 10 }}>Descarga un archivo con servicios, precios, fotos y datos. Útil antes de cambiar de dispositivo.</p>
        <div className="acciones-fila">
          <button className="btn btn-linea" onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([JSON.stringify(getConfig(), null, 2)], { type: "application/json" }));
            a.download = "clau-juli-config.json"; a.click(); URL.revokeObjectURL(a.href);
          }}><Icono n="descarga" /> Descargar respaldo</button>
          <label className="btn btn-linea"><Icono n="mas" /> Restaurar desde archivo
            <input type="file" accept="application/json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              try { const c = JSON.parse(await f.text()); if (!c.negocio || !c.servicios) throw 0; if (confirm("¿Reemplazar la configuración actual por la del archivo?")) guardarConfig(c); } catch { alert("Ese archivo no parece un respaldo válido."); }
            }} /></label>
          <button className="btn btn-peligro" onClick={() => { if (confirm("¿Volver todo (servicios, precios, fotos, datos) a los valores iniciales?")) restaurarConfig(); }}>Restablecer valores iniciales</button>
        </div>
      </div>
    </div>
  );
}


/** Porcentaje con coma o punto (6,6 / 6.60): se escribe como texto para que no quede un 0 adelante. */
function CampoPorcentaje({ valor, alCambiar }: { valor: number; alCambiar: (v: number) => void }) {
  const [txt, setTxt] = useState(valor ? String(valor).replace(".", ",") : "");
  return (
    <label className="campo"><span>Recargo de Mercado Pago que paga la clienta (%)</span>
      <input inputMode="decimal" placeholder="0" value={txt} onChange={(e) => {
        const t = e.target.value.replace(/[^0-9.,]/g, "");
        setTxt(t);
        const n = Number(t.replace(",", "."));
        alCambiar(Number.isFinite(n) ? Math.max(0, Math.min(20, n)) : 0);
      }} />
    </label>
  );
}
