import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Encabezado, Pie, Anuncio } from "./components/Layout";
import Inicio from "./pages/Inicio";
import Reservar from "./pages/Reservar";
import MisTurnos from "./pages/MisTurnos";
import TurnoListo from "./pages/TurnoListo";
import Admin from "./pages/admin/Admin";
import IrAWhatsApp from "./pages/IrAWhatsApp";

function SubirAlCambiar() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  const { pathname, search } = useLocation();
  const esAdmin = pathname.startsWith("/admin");
  return (
    <>
      <SubirAlCambiar />
      {!esAdmin && <Anuncio />}
      {!esAdmin && <Encabezado />}
      <Routes>
        <Route path="/" element={<Inicio />} />
        {/* key: si cambia el servicio/profesional del link, el formulario arranca de nuevo con esa selección */}
        <Route path="/reservar" element={<Reservar key={search} />} />
        <Route path="/turno-listo" element={<TurnoListo />} />
        <Route path="/mis-turnos" element={<MisTurnos />} />
        <Route path="/wsp" element={<IrAWhatsApp />} />
        <Route path="/admin/*" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!esAdmin && <Pie />}
    </>
  );
}
