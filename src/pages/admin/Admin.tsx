import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { NEGOCIO, setModoAdmin, useConfig } from "../../lib/config";
import { borrarTodo, cargarEjemplos, estadoDatos, setDatosAdmin, useDatos } from "../../lib/store";
import { crearCuenta, entrar, recuperar, salir, useAcceso } from "../../lib/acceso";
import { hayNube } from "../../lib/supabase";
import Icono from "../../components/Icono";
import Agenda, { SenasPagina, useSenasPendientes } from "./Agenda";
import Clientes from "./Clientes";
import Metricas from "./Metricas";
import { PuestaAPunto, ServiciosAdmin, EquipoAdmin, FotosAdmin, NegocioAdmin, AvisosAdmin, IntegracionesAdmin, SeguridadAdmin } from "./Ajustes";

export default function Admin() {
  useConfig();
  useDatos();
  const acceso = useAcceso();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const [avanzado, setAvanzado] = useState(false);
  const { lista: senas } = useSenasPendientes();
  const enAvanzado = /^\/admin\/(avisos|integraciones|puesta-a-punto|seguridad)/.test(pathname);
  useEffect(() => { setModoAdmin(acceso === "admin"); setDatosAdmin(acceso === "admin"); }, [acceso]);
  if (!hayNube) return <Aviso titulo="Falta conectar la base de datos" texto="Este sitio no tiene configuradas las variables de Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY)." />;
  if (acceso === "cargando") return <Aviso titulo="Cargando…" />;
  if (acceso === "sin-permiso") return <Aviso titulo="Esta cuenta no tiene permiso" texto="Entraste con una cuenta que no es de administración. Pedí que agreguen tu mail como administrador." accion={<button className="btn btn-linea btn-bloque" onClick={() => salir()}>Cerrar sesión</button>} />;
  if (acceso === "fuera") return <Login />;

  return (
    <div className="admin">
      {menu && <div className="admin-velo" onClick={() => setMenu(false)} aria-hidden="true" />}
      <aside className={`admin-lateral ${menu ? "abierto" : ""}`}>
        <div className="admin-marca"><span className="logo-marca">{NEGOCIO.nombre}</span><small>Panel de {NEGOCIO.prefijo.toLowerCase()}</small></div>
        <nav onClick={() => setMenu(false)}>
          <p className="nav-grupo">Día a día</p>
          <NavLink to="/admin/senas"><Icono n="check" /> Señas por confirmar{senas.length > 0 && <em className="nav-cuenta">{senas.length}</em>}</NavLink>
          <NavLink to="/admin" end><Icono n="agenda" /> Agenda</NavLink>
          <NavLink to="/admin/clientes"><Icono n="usuarios" /> Clientes</NavLink>
          <NavLink to="/admin/metricas"><Icono n="grafico" /> Métricas</NavLink>
          <p className="nav-grupo">Mi negocio</p>
          <NavLink to="/admin/servicios"><Icono n="tijera" /> Servicios y precios</NavLink>
          <NavLink to="/admin/equipo"><Icono n="usuario" /> Equipo y horarios</NavLink>
          <NavLink to="/admin/fotos"><Icono n="foto" /> Fotos</NavLink>
          <NavLink to="/admin/negocio"><Icono n="pin" /> Datos y links</NavLink>
        </nav>
        <button type="button" className="nav-grupo nav-grupo-boton" aria-expanded={avanzado || enAvanzado} onClick={() => setAvanzado((a) => !a)}>
          Configuración avanzada <span aria-hidden="true">{avanzado || enAvanzado ? "−" : "+"}</span>
        </button>
        {(avanzado || enAvanzado) && (
          <nav onClick={() => setMenu(false)}>
            <NavLink to="/admin/avisos"><Icono n="mail" /> Avisos de turnos</NavLink>
            <NavLink to="/admin/puesta-a-punto"><Icono n="check" /> Puesta a punto</NavLink>
            <NavLink to="/admin/integraciones"><Icono n="mas" /> Integraciones</NavLink>
            <NavLink to="/admin/seguridad"><Icono n="candado" /> Seguridad</NavLink>
          </nav>
        )}
        <div className="admin-pie">
          <Link to="/" className="admin-link"><Icono n="link" t={16} /> Ver sitio público</Link>
          {!hayNube && <button className="admin-link" onClick={() => { if (confirm("¿Cargar turnos de ejemplo para probar el panel? Reemplaza los turnos actuales.")) cargarEjemplos(); }}><Icono n="reiniciar" t={16} /> Cargar turnos de ejemplo</button>}
          {!hayNube && <button className="admin-link" onClick={() => { if (confirm("¿Borrar TODOS los turnos y bloqueos? No se puede deshacer.")) borrarTodo(); }}><Icono n="x" t={16} /> Borrar todos los turnos</button>}
          <button className="admin-link" onClick={() => salir()}><Icono n="salir" t={16} /> Cerrar sesión</button>
        </div>
      </aside>
      <div className="admin-principal">
        {estadoDatos.error && <p className="error" style={{ marginBottom: 12 }}>No se pudieron actualizar los datos: {estadoDatos.error}</p>}
        <div className="admin-barra">
          <button className="admin-menu" onClick={() => setMenu((m) => !m)} aria-label="Menú del panel"><Icono n="menu" t={22} /></button>
          <span className="admin-barra-titulo">{NEGOCIO.nombre} · Panel</span>
        </div>
        <Routes>
          <Route index element={<Agenda />} />
          <Route path="senas" element={<SenasPagina />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="metricas" element={<Metricas />} />
          <Route path="servicios" element={<ServiciosAdmin />} />
          <Route path="equipo" element={<EquipoAdmin />} />
          <Route path="fotos" element={<FotosAdmin />} />
          <Route path="negocio" element={<NegocioAdmin />} />
          <Route path="avisos" element={<AvisosAdmin />} />
          <Route path="integraciones" element={<IntegracionesAdmin />} />
          <Route path="puesta-a-punto" element={<PuestaAPunto />} />
          <Route path="seguridad" element={<SeguridadAdmin />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </div>
    </div>
  );
}

function Aviso({ titulo, texto, accion }: { titulo: string; texto?: string; accion?: React.ReactNode }) {
  return (
    <main className="login"><div className="login-caja">
      <span className="logo-marca">{NEGOCIO.nombre}</span><h1>{titulo}</h1>{texto && <p>{texto}</p>}{accion}
      <Link to="/" className="volver"><Icono n="volver" t={16} /> Volver al sitio</Link>
    </div></main>
  );
}

function Login() {
  const [modo, setModo] = useState<"entrar" | "crear" | "olvide">("entrar");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(""); setOcupado(true);
    try {
      setMsg(modo === "entrar" ? await entrar(email, clave) : modo === "crear" ? await crearCuenta(email, clave) : await recuperar(email));
    } finally { setOcupado(false); }
  };
  return (
    <main className="login">
      <form className="login-caja" onSubmit={enviar}>
        <span className="logo-marca">{NEGOCIO.nombre}</span>
        <h1>{modo === "crear" ? "Crear cuenta" : modo === "olvide" ? "Recuperar contraseña" : "Panel del local"}</h1>
        <p>{modo === "crear" ? "Usá el mail con el que te dieron acceso como administrador." : modo === "olvide" ? "Te mandamos un link para elegir una contraseña nueva." : "Entrá para administrar turnos, precios y fotos."}</p>
        <label className="campo" style={{ width: "100%", textAlign: "left" }}><span>Mail</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>
        {modo !== "olvide" && <label className="campo" style={{ width: "100%", textAlign: "left" }}><span>Contraseña</span>
          <input type="password" autoComplete={modo === "crear" ? "new-password" : "current-password"} required minLength={6} value={clave} onChange={(e) => setClave(e.target.value)} /></label>}
        {msg && <p className={msg.startsWith("Te mandamos") || msg.startsWith("Si el mail") ? "ayuda" : "error"}>{msg}</p>}
        <button className="btn btn-principal btn-grande btn-bloque" type="submit" disabled={ocupado}>{modo === "crear" ? "Crear cuenta" : modo === "olvide" ? "Enviar link" : "Entrar"}</button>
        <div className="ayuda centrado" style={{ padding: 0 }}>
          {modo !== "entrar" && <button type="button" className="enlace-boton" onClick={() => { setModo("entrar"); setMsg(""); }}>Ya tengo cuenta</button>}
          {modo === "entrar" && <button type="button" className="enlace-boton" onClick={() => { setModo("crear"); setMsg(""); }}>Crear cuenta</button>}
          {modo === "entrar" && <button type="button" className="enlace-boton" onClick={() => { setModo("olvide"); setMsg(""); }}>Olvidé mi contraseña</button>}
        </div>
        <Link to="/" className="volver"><Icono n="volver" t={16} /> Volver al sitio</Link>
      </form>
    </main>
  );
}
