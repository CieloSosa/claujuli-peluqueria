import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { NEGOCIO, profesionalPorId, servicioPorId } from "../lib/config";
import { fechaLarga, precio } from "../lib/fechas";
import { estadoTurno, iniciarPago, subirComprobante, type EstadoPublico } from "../lib/store";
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
  const [subiendo, setSubiendo] = useState(false);
  const [copiado, setCopiado] = useState("");
  const copiar = (cual: string, texto: string) => { void navigator.clipboard?.writeText(texto).then(() => { setCopiado(cual); setTimeout(() => setCopiado(""), 2000); }).catch(() => undefined); };
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setSubiendo(true); setError("");
    try { await subirComprobante(id, f); setIntentos((n) => n + 1); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo subir."); } finally { setSubiendo(false); }
  };

  useEffect(() => {
    let vivo = true;
    const tick = async () => {
      const e = id ? await estadoTurno(id) : null;
      if (!vivo) return;
      setT(e);
      if (e?.estado === "pendiente_pago" && !fallo) setTimeout(() => setIntentos((n) => n + 1), e.metodo === "transferencia" ? 10000 : 3000);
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
  const esTransf = t.metodo === "transferencia";
  const pasaron = intentos >= 30 && !esTransf; // ~90 s sin novedades
  return (
    <main className="pagina-reserva"><div className="contenedor confirmacion">
      {t.estado === "pendiente_pago" && esTransf ? (<>
        <h1 className="transf-titulo">Reservamos tu horario</h1>
        <p className="transf-sub">{servicioPorId(t.servicio_id)?.nombre} con {profesionalPorId(t.profesional_id)?.nombre}<br />{fechaLarga(t.fecha)} · {t.inicio} h</p>
        <div className="transf-caja">
          <p className="transf-paso"><b>1.</b> Transferí <b>{precio(Number(t.monto ?? NEGOCIO.sena?.monto ?? 0))}</b> a este alias:</p>
          <div className="transf-dato">
            <span className="transf-alias">{NEGOCIO.sena?.alias}</span>
            <button type="button" className="btn btn-linea btn-chico" onClick={() => copiar("alias", NEGOCIO.sena?.alias ?? "")}>{copiado === "alias" ? "Copiado ✓" : "Copiar"}</button>
          </div>
          {NEGOCIO.sena?.titular && <p className="transf-chico">Titular: {NEGOCIO.sena.titular}</p>}
          <p className="transf-paso"><b>2.</b> En el concepto poné este código:</p>
          <div className="transf-dato">
            <span className="transf-codigo">{t.codigo}</span>
            <button type="button" className="btn btn-linea btn-chico" onClick={() => copiar("codigo", t.codigo)}>{copiado === "codigo" ? "Copiado ✓" : "Copiar"}</button>
          </div>
          <p className="transf-chico">Tu horario queda guardado hasta las <b>{t.expira_en ? new Date(t.expira_en).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "—"} h</b>.</p>
        </div>
        {t.comprobante ? <p className="aviso-sena"><b>Recibimos tu comprobante.</b> Lo estamos revisando y apenas veamos la transferencia confirmamos tu turno. Esta página se actualiza sola.</p> : (<div className="transf-caja">
          <p className="transf-paso"><b>3.</b> Subí el comprobante (foto o PDF):</p>
          <label className="btn btn-principal btn-bloque" style={{ cursor: "pointer" }}>{subiendo ? "Subiendo…" : "Subir comprobante"}<input type="file" accept="image/*,application/pdf" hidden disabled={subiendo} onChange={(e) => void subir(e.target.files?.[0])} /></label>
        </div>)}
        {error && <p className="error">{error}</p>}
        {NEGOCIO.whatsapp && <a className="transf-wsp" target="_blank" rel="noopener" href={`https://wa.me/${NEGOCIO.whatsapp}?text=${encodeURIComponent(`Hola! Hice la transferencia de la seña. Código ${t.codigo}.`)}`}>¿Preferís mandarlo por WhatsApp?</a>}
      </>) : t.estado === "pendiente_pago" ? (<>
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
