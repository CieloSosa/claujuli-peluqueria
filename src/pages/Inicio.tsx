import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NEGOCIO, RESEÑAS, SERVICIOS, profesionalesVisibles, useConfig } from "../lib/config";
import { linkInstagram } from "../components/Layout";
import { duracionTexto, precio } from "../lib/fechas";
import Icono from "../components/Icono";


/** Aparición suave de los bloques al hacer scroll */
function useAparecer() {
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("visible"), io.unobserve(e.target))), { threshold: 0.12 });
    document.querySelectorAll(".aparece").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

export default function Inicio() {
  useConfig();
  useAparecer();
  // El botón fijo solo aparece después de la portada (que ya tiene el suyo) y se esconde en Contacto
  const [flotante, setFlotante] = useState(false);
  useEffect(() => {
    const hero = document.querySelector(".hero"), contacto = document.getElementById("contacto");
    if (!hero) return;
    let pasoHero = false, enContacto = false;
    const act = () => setFlotante(pasoHero && !enContacto);
    const ioH = new IntersectionObserver(([e]) => { pasoHero = !e.isIntersecting; act(); });
    ioH.observe(hero);
    const ioC = new IntersectionObserver(([e]) => { enContacto = e.isIntersecting; act(); }, { threshold: 0.25 });
    if (contacto) ioC.observe(contacto);
    return () => { ioH.disconnect(); ioC.disconnect(); };
  }, []);
  const [cat, setCat] = useState("Todos");
  const activos = SERVICIOS.filter((s) => s.activo);
  const CATEGORIAS = useMemo(() => ["Todos", ...Array.from(new Set(activos.map((s) => s.categoria)))], [activos]);
  const servicios = useMemo(() => activos.filter((s) => cat === "Todos" || s.categoria === cat), [activos, cat]);
  const wa = `https://wa.me/${NEGOCIO.whatsapp}`;
  // Abre Google Maps (la app en el celular): con el link exacto del local si está cargado; si no, buscando la dirección
  const linkMapa = NEGOCIO.linkMapa?.trim() || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(NEGOCIO.direccion)}`;

  return (
    <main>
      {/* ---------- Portada ---------- */}
      <section className="hero" style={{ backgroundImage: `url(${NEGOCIO.fotos.hero})` }}>
        <div className="hero-velo" />
        <div className="contenedor hero-in">
          <p className="sobretitulo claro">{NEGOCIO.prefijo} · {NEGOCIO.bajada}</p>
          <h1>{NEGOCIO.slogan}</h1>
          <p className="hero-texto">Reservá online en menos de un minuto: elegí el servicio, quién te atiende y el horario que te queda cómodo.</p>
          <div className="hero-botones">
            <Link to="/reservar" className="btn btn-principal btn-grande">Reservar turno <Icono n="flecha" /></Link>
            <a href="#servicios" className="hero-enlace" onClick={(e) => { e.preventDefault(); document.getElementById("servicios")?.scrollIntoView({ behavior: "smooth" }); }}>Ver servicios y precios ↓</a>
          </div>
          <div className="hero-datos">
            {NEGOCIO.avisoSinTurno && <div><b><Icono n="check" t={26} /></b><span>{NEGOCIO.avisoSinTurno}</span></div>}
            <div><b>24/7</b><span>reservas online</span></div>
            <div><b><Icono n="pin" t={26} /></b><span>{NEGOCIO.barrio}</span></div>
          </div>
        </div>
      </section>

      {/* ---------- Servicios ---------- */}
      <section id="servicios" className="seccion">
        <div className="contenedor">
          <div className="seccion-cabeza aparece">
            <div>
              <p className="sobretitulo">Servicios</p>
              <h2>Lo que hacemos</h2>
            </div>
            <div className="chips" role="tablist">
              {CATEGORIAS.map((c) => (
                <button key={c} className={`chip ${cat === c ? "activo" : ""}`} onClick={() => setCat(c)} role="tab" aria-selected={cat === c}>{c}</button>
              ))}
            </div>
          </div>
          <div className="grilla-servicios">
            {servicios.map((s) => (
              <article key={s.id} className="servicio aparece visible">
                <div className="servicio-foto" style={{ backgroundImage: `url(${s.imagen})` }}><span className="etiqueta">{s.promo ?? s.categoria}</span></div>
                <div className="servicio-cuerpo">
                  <h3>{s.nombre}</h3>
                  <p>{s.descripcion}</p>
                  <div className="servicio-pie">
                    {s.duracion > 0 ? <span className="duracion"><Icono n="reloj" t={15} /> {duracionTexto(s.duracion)}</span> : <span />}
                    <span className="monto">{precio(s.precio)}</span>
                  </div>
                  <Link to={`/reservar?servicio=${s.id}`} className="enlace enlace-servicio">Reservar este servicio <Icono n="flecha" t={15} /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Nosotros ---------- */}
      <section className="seccion seccion-arena">
        <div className="contenedor nosotros">
          <div className="nosotros-foto aparece" style={{ backgroundImage: `url(${NEGOCIO.fotos.nosotros})` }} />
          <div className="aparece">
            <p className="sobretitulo">El estudio</p>
            <h2>Un lugar para sentirte bien</h2>
            <p className="texto-grande">{NEGOCIO.descripcion}</p>
            <ul className="beneficios">
              {NEGOCIO.avisoSinTurno && <li><Icono n="check" /> {NEGOCIO.avisoSinTurno}</li>}
              <li><Icono n="check" /> Reservá tu turno online, a cualquier hora</li>
              <li><Icono n="check" /> Corte, color, tratamientos y depilación con cera</li>
              <li><Icono n="check" /> Atención personalizada, a tu medida</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ---------- Equipo ---------- */}
      <section id="equipo" className="seccion">
        <div className="contenedor">
          <div className="seccion-cabeza aparece"><div><p className="sobretitulo">Equipo</p><h2>Quiénes te atienden</h2></div></div>
          <div className="grilla-equipo">
            {profesionalesVisibles().map((p) => (
              <article key={p.id} className="miembro aparece">
                <div className="miembro-foto" style={p.foto ? { backgroundImage: `url(${p.foto})` } : { background: `linear-gradient(140deg, ${p.color}, #a9d6ee)` }}>{!p.foto && <span className="inicial">{p.nombre[0]}</span>}</div>
                <h3>{p.nombre}</h3>
                <p className="rol" style={{ color: p.color }}>{p.rol}</p>
                {p.bio && <p>{p.bio}</p>}
                <Link to={`/reservar?profesional=${p.id}`} className="enlace">Reservar con {p.nombre.split(" ")[0]} <Icono n="flecha" t={15} /></Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Trabajos ---------- */}
      <section id="trabajos" className="seccion seccion-oscura">
        <div className="contenedor">
          <div className="seccion-cabeza aparece"><div><p className="sobretitulo claro">Trabajos</p><h2>Nuestros trabajos</h2></div>
            {NEGOCIO.instagram && <p className="nota-seccion">Seguinos en Instagram <a href={linkInstagram(NEGOCIO.instagram)} target="_blank" rel="noopener"><b>{NEGOCIO.instagram}</b></a></p>}</div>
          <div className="galeria">
            {NEGOCIO.fotos.galeria.map((f, i) => <div key={i} className={`galeria-item aparece g${i}`} style={{ backgroundImage: `url(${f})` }} />)}
          </div>
        </div>
      </section>

      {/* ---------- Reseñas ---------- */}
      {RESEÑAS.length > 0 && <section className="seccion">
        <div className="contenedor">
          <div className="seccion-cabeza aparece"><div><p className="sobretitulo">Reseñas</p><h2>Lo que dicen nuestras clientas y clientes</h2></div></div>
          <div className="grilla-resenas">
            {RESEÑAS.map((r) => (
              <figure key={r.nombre} className="resena aparece">
                <div className="estrellas">{Array.from({ length: 5 }, (_, i) => <Icono key={i} n="estrella" t={16} className={i < r.estrellas ? "llena" : ""} />)}</div>
                <blockquote>“{r.texto}”</blockquote>
                <figcaption>{r.nombre}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>}

      {/* ---------- Contacto ---------- */}
      <section id="contacto" className="seccion seccion-arena">
        <div className="contenedor contacto">
          <div className="aparece">
            <p className="sobretitulo">Contacto</p>
            <h2>Te esperamos</h2>
            <div className="contacto-datos">
              <p><Icono n="pin" /> <a href={linkMapa} target="_blank" rel="noopener">{NEGOCIO.direccion}</a></p>
              <p><Icono n="tel" /> {NEGOCIO.telefono}</p>
              {NEGOCIO.email && <p><Icono n="mail" /> {NEGOCIO.email}</p>}
            </div>
            <table className="tabla-horarios"><tbody>
              {NEGOCIO.horarios.map((h) => <tr key={h.dias}><td>{h.dias}</td><td>{h.horas}</td></tr>)}
            </tbody></table>
            <p className="ayuda" style={{ margin: "-12px 0 22px" }}>Tolerancia de llegada: 10 minutos.</p>
            <div className="hero-botones"><Link to="/reservar" className="btn btn-principal">Reservar turno <Icono n="flecha" /></Link>
            {NEGOCIO.whatsapp && <a href={wa} target="_blank" rel="noopener" className="btn btn-linea"><Icono n="whatsapp" /> Escribinos por WhatsApp</a>}</div>
          </div>
          <div className="mapa-caja aparece">
          <iframe className="mapa" title="Mapa de la zona"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${NEGOCIO.mapa.lng - 0.012}%2C${NEGOCIO.mapa.lat - 0.007}%2C${NEGOCIO.mapa.lng + 0.012}%2C${NEGOCIO.mapa.lat + 0.007}&layer=mapnik&marker=${NEGOCIO.mapa.lat}%2C${NEGOCIO.mapa.lng}`} loading="lazy" />
          <a className="mapa-enlace" href={linkMapa} target="_blank" rel="noopener" aria-label="Abrir la ubicación en Google Maps"><span className="btn btn-principal"><Icono n="pin" /> Cómo llegar · Abrir en Google Maps</span></a>
          </div>
        </div>
      </section>

      {/* Botón fijo para celular */}
      <Link to="/reservar" className={`reservar-flotante ${flotante ? "ver" : ""}`}><Icono n="calendario" /> Reservar turno</Link>
    </main>
  );
}
