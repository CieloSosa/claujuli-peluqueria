import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { NEGOCIO, useConfig } from "../lib/config";
import Icono from "./Icono";

export function Logo({ claro = false }: { claro?: boolean }) {
  useConfig();
  return (
    <Link to="/" className={`logo ${claro ? "logo-claro" : ""}`} aria-label={`${NEGOCIO.prefijo} ${NEGOCIO.nombre}, inicio`}>
      <span className="logo-bajada">{NEGOCIO.prefijo}</span>
      <span className="logo-marca">{NEGOCIO.nombre}</span>
    </Link>
  );
}

export function Encabezado() {
  useConfig();
  const { pathname } = useLocation();
  const [scroll, setScroll] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const enInicio = pathname === "/";
  useEffect(() => {
    const f = () => setScroll(window.scrollY > 40);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => setAbierto(false), [pathname]);
  const transparente = enInicio && !scroll && !abierto;
  const ancla = (id: string) => (enInicio ? `#${id}` : undefined);
  const irA = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault(); setAbierto(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <header className={`encabezado ${transparente ? "transparente" : ""}`}>
      <div className="contenedor encabezado-in">
        <Logo claro={transparente} />
        <nav className={`nav ${abierto ? "abierto" : ""}`}>
          {enInicio ? (
            <>
              <a href={ancla("servicios")} onClick={irA("servicios")}>Servicios</a>
              <a href={ancla("equipo")} onClick={irA("equipo")}>Equipo</a>
              <a href={ancla("trabajos")} onClick={irA("trabajos")}>Trabajos</a>
              <a href={ancla("contacto")} onClick={irA("contacto")}>Contacto</a>
            </>
          ) : (
            <Link to="/">Inicio</Link>
          )}
          <NavLink to="/mis-turnos">Mis turnos</NavLink>
          <Link to="/reservar" className="btn btn-principal btn-chico nav-reservar">Reservar turno</Link>
          <Link to="/admin" className="nav-acceso" aria-label="Acceso del personal" title="Acceso del personal" onClick={() => setAbierto(false)}><Icono n="candado" t={15} /><span>Acceso del local</span></Link>
        </nav>
        <button className="hamburguesa" onClick={() => setAbierto((a) => !a)} aria-label="Menú"><Icono n={abierto ? "x" : "menu"} t={24} /></button>
      </div>
    </header>
  );
}

export function Pie() {
  useConfig();
  return (
    <footer className="pie">
      <div className="contenedor pie-grid">
        <div>
          <Logo claro />
          <p className="pie-texto">{NEGOCIO.descripcion}</p>
        </div>
        <div>
          <h4>Visitanos</h4>
          <p><Icono n="pin" t={15} /> {NEGOCIO.direccion}</p>
          <p><Icono n="tel" t={15} /> {NEGOCIO.telefono}</p>
          {NEGOCIO.instagram && <p><Icono n="insta" t={15} /> <a href={linkInstagram(NEGOCIO.instagram)} target="_blank" rel="noopener">{NEGOCIO.instagram}</a></p>}
        </div>
        <div>
          <h4>Horarios</h4>
          {NEGOCIO.horarios.map((h) => <p key={h.dias}><span>{h.dias}</span> <b>{h.horas}</b></p>)}
        </div>
        <div>
          <h4>Turnos</h4>
          <p><Link to="/reservar">Reservar online</Link></p>
          <p><Link to="/mis-turnos">Ver o cancelar mi turno</Link></p>
          <p><Link to="/admin">Acceso del local</Link></p>
        </div>
      </div>
      <div className="contenedor pie-legal">
        <span>© {new Date().getFullYear()} {NEGOCIO.prefijo} {NEGOCIO.nombre} · {NEGOCIO.bajada}</span>
      </div>
    </footer>
  );
}

/** Franja superior para promos o avisos (se edita en el panel; vacía = no se muestra). Se puede cerrar. */
export function Anuncio() {
  useConfig();
  const [cerrado, setCerrado] = useState(() => sessionStorage.getItem("claujuli:anuncio") === NEGOCIO.anuncio);
  if (!NEGOCIO.anuncio || cerrado) return null;
  return (
    <div className="aviso-demo">
      <span>{NEGOCIO.anuncio}</span>
      <button onClick={() => { sessionStorage.setItem("claujuli:anuncio", NEGOCIO.anuncio); setCerrado(true); }} aria-label="Cerrar aviso"><Icono n="x" t={16} /></button>
    </div>
  );
}

export const linkInstagram = (u: string) => (u.startsWith("http") ? u : `https://instagram.com/${u.replace(/^@/, "")}`);
