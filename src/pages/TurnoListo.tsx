import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { NEGOCIO } from "../lib/config";
import { estadoTurno, iniciarPago, type EstadoPublico } from "../lib/store";
import { Confirmacion } from "./Reservar";
import type { Turno } from "../lib/tipos";

/** Pantalla a la que vuelve Mercado Pago después de pagar la seña. */
export default function TurnoListo() {
  const [q] = useSearchParams();
  const id = q.get("id") ?? "";
  const fallo = q.get("pago") === "fallo";
  const [t, setT] = useState<EstadoPublico | null | undefined>(undefined);
  const [intentos, setIntentos] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    const tick = async () => {
      const e = id ? await estadoTurno(id) : null;
      if (!vivo) return;
      setT(e);
      if (e?.estado === "pendiente_pago" && !fallo) setTimeout(() => setIntentos((n) => n + 1), 3000);
    };
    void tick();
    return () => { vivo = false; };
  }, [id, intentos, fallo]);

  const reintentar = async () => { try { window.location.href = await iniciarPago(id); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo abrir Mercado Pago."); } };

  if (t === undefined) return <main className="pagina-reserva"><div className="contenedor confirmacion"><p className="texto-grande">Verificando tu pago…</p></div></main>;
  if (!t) return <main className="pagina-reserva"><div className="contenedor confirmacion"><h1>No encontramos tu turno</h1><Link className="btn btn-principal" to="/reservar">Reservar de nuevo</Link></div></main>;
  if (t.estado === "confirmado" || t.estado === "atendido") {
    const turno: Turno = { id: t.id, codigo: t.codigo, servicioId: t.servicio_id, profesionalId: t.profesional_id, fecha: t.fecha, inicio: t.inicio, fin: t.fin,
      cliente: { nombre: t.nombre, telefono: "" }, estado: "confirmado", origen: "web", creadoEn: "" };
    return <Confirmacion turno={turno} />;
  }
  const pasaron = intentos >= 30; // ~90 s sin novedades
  return (
    <main className="pagina-reserva"><div className="contenedor confirmacion">
      {t.estado === "pendiente_pago" ? (<>
        <h1>{fallo ? "El pago no se completó" : pasaron ? "Todavía no vemos el pago" : "Estamos confirmando tu pago…"}</h1>
        <p className="texto-grande">{fallo ? "Tu horario sigue reservado unos minutos. Podés intentar de nuevo." : pasaron ? "Si ya pagaste, en unos minutos te llega la confirmación. Si no, podés intentar de nuevo mientras el horario siga reservado." : "No cierres esta página, tarda unos segundos."}</p>
        {(fallo || pasaron) && <button className="btn btn-principal" onClick={reintentar}>Pagar la seña</button>}
        {error && <p className="error">{error}</p>}
      </>) : (<>
        <h1>El horario se liberó</h1>
        <p className="texto-grande">Pasaron los 15 minutos sin pago. Si ya pagaste, escribinos{NEGOCIO.whatsapp ? " por WhatsApp" : ""} con el código <b>{t.codigo}</b> y lo resolvemos.</p>
        <Link className="btn btn-principal" to="/reservar">Elegir otro horario</Link>
      </>)}
    </div></main>
  );
}
