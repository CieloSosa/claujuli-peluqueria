/**
 * Seña con Mercado Pago (Checkout Pro).
 *   POST { accion: "estado" }                      -> { configurado }
 *   POST { accion: "crear", turno_id, volver }     -> { url }   (link de pago de la seña)
 *   POST ?source=mp  (aviso de Mercado Pago)       -> confirma el turno si el pago está aprobado
 * El token de Mercado Pago vive SOLO como secreto de esta función: MP_ACCESS_TOKEN.
 * El monto sale de la configuración del sitio (negocio.sena.monto), nunca del navegador.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TOKEN = Deno.env.get("MP_ACCESS_TOKEN") ?? "";
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pago`;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const aMin = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };

const mp = (path: string, init: RequestInit = {}) =>
  fetch(`https://api.mercadopago.com${path}`, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

async function config() {
  const { data } = await sb.from("config").select("data").eq("id", 1).maybeSingle();
  return data?.data ?? {};
}

async function crear(turnoId: string, volver: string) {
  if (!TOKEN) return json({ error: "Los pagos todavía no están configurados." }, 503);
  if (!UUID.test(turnoId)) return json({ error: "Turno inválido." }, 400);
  let base: URL;
  try { base = new URL(volver); } catch { return json({ error: "Dirección de vuelta inválida." }, 400); }
  // Solo se vuelve a nuestro propio sitio (evita redirecciones a páginas ajenas).
  const local = ["localhost", "127.0.0.1"].includes(base.hostname);
  const propio = ["qr.agenciasunsky.store", "qr.agenciasunsky.com"].includes(base.hostname);
  if (!local && !(propio && base.protocol === "https:")) return json({ error: "Dirección de vuelta inválida." }, 400);

  const { data: t } = await sb.from("turnos").select("*").eq("id", turnoId).maybeSingle();
  if (!t) return json({ error: "No encontramos el turno." }, 404);
  if (t.estado !== "pendiente_pago") return json({ error: "Este turno ya no espera pago." }, 409);
  if (new Date(t.expira_en) < new Date()) return json({ error: "Pasaron los 15 minutos para pagar. Volvé a elegir el horario." }, 410);

  const cfg = await config();
  const sena = cfg.negocio?.sena;
  const monto = Math.round(Number(sena?.monto));
  if (!sena?.activa || !(monto > 0)) return json({ error: "La seña no está activa." }, 409);
  // Si hay recargo, la clienta paga la comisión de Mercado Pago y a Claudia le llegan los $monto limpios.
  const recargo = Number(sena?.recargoMp) || 0;
  const cobrado = recargo > 0 && recargo < 50 ? Math.ceil(monto / (1 - recargo / 100)) : monto;
  const serv = (cfg.servicios ?? []).find((s: { id: string }) => s.id === t.servicio_id);

  const volverA = (extra: string) => `${base.origin}${base.pathname}#/turno-listo?id=${t.id}${extra}`;
  const r = await mp("/checkout/preferences", {
    method: "POST",
    body: JSON.stringify({
      items: [{ id: t.codigo, title: `Seña de reserva · ${serv?.nombre ?? "Turno"} (${t.fecha} ${t.inicio} h)`, quantity: 1, currency_id: "ARS", unit_price: cobrado }],
      external_reference: t.id,
      notification_url: `${FN}?source=mp`,
      back_urls: { success: volverA(""), pending: volverA(""), failure: volverA("&pago=fallo") },
      auto_return: "approved",
      // Una sola cuota y sin pagos en efectivo (tardan días y el turno vence a los 15 minutos).
      payment_methods: { installments: 1, excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      expires: true,
      expiration_date_to: new Date(t.expira_en).toISOString(),
      statement_descriptor: "CLAU Y JULI",
    }),
  });
  const pref = await r.json().catch(() => ({}));
  if (!r.ok || !pref.init_point) { console.error("MP preferencia", r.status, JSON.stringify(pref).slice(0, 300)); return json({ error: "Mercado Pago no respondió. Probá de nuevo en un momento." }, 502); }
  await sb.from("turnos").update({ pago: { monto, cobrado, preferencia: pref.id } }).eq("id", t.id);
  return json({ url: pref.init_point });
}

async function hayConflicto(t: { id: string; profesional_id: string; fecha: string; inicio: string; fin: string }) {
  const { data } = await sb.from("turnos").select("id,inicio,fin,estado,expira_en").eq("profesional_id", t.profesional_id).eq("fecha", t.fecha).neq("id", t.id).neq("estado", "cancelado");
  return (data ?? []).some((o) => !(o.estado === "pendiente_pago" && new Date(o.expira_en) < new Date()) && aMin(o.inicio) < aMin(t.fin) && aMin(t.inicio) < aMin(o.fin));
}

async function aviso(asunto: string, resumen: string) {
  await sb.rpc("enviar_aviso", { p_asunto: asunto, p_resumen: resumen, p_turno: {} });
}

async function webhook(paymentId: string) {
  if (!TOKEN || !/^\d+$/.test(paymentId)) return json({ ok: true });
  // El estado real se consulta a Mercado Pago con nuestro token: no se confía en lo que llega en el aviso.
  const r = await mp(`/v1/payments/${paymentId}`);
  if (!r.ok) return json({ error: "No se pudo verificar el pago." }, 502);
  const p = await r.json();
  if (p.status !== "approved" || p.currency_id !== "ARS" || !UUID.test(p.external_reference ?? "")) return json({ ok: true });
  const { data: t } = await sb.from("turnos").select("*").eq("id", p.external_reference).maybeSingle();
  if (!t || t.pago?.aprobado_en) return json({ ok: true }); // ya procesado
  const esperado = Number(t.pago?.monto ?? 0);
  const cobradoEsperado = Number(t.pago?.cobrado ?? esperado);
  if (!(esperado > 0) || Number(p.transaction_amount) < cobradoEsperado) { console.error("Monto inesperado", paymentId); return json({ ok: true }); }

  const pago = { ...(t.pago ?? {}), payment_id: String(p.id), aprobado_en: new Date().toISOString(), monto: esperado };
  if (t.estado === "confirmado" || (t.estado !== "atendido" && t.estado !== "ausente" && t.estado !== "cancelado" && !(await hayConflicto(t)))) {
    await sb.from("turnos").update({ estado: "confirmado", pago, expira_en: null }).eq("id", t.id); // el trigger avisa a Claudia
  } else {
    // Pagó pero el horario ya lo ocupó otra persona (pasaron los 15 min) o el turno estaba cancelado: hay que devolverle la seña.
    await sb.from("turnos").update({ pago: { ...pago, devolver: true } }).eq("id", t.id);
    await aviso(`DEVOLVER SEÑA: ${t.cliente?.nombre ?? ""} pagó pero el horario se ocupó`,
      `Pago de Mercado Pago N° ${p.id} por $${esperado}.\nTurno ${t.codigo} (${t.fecha} ${t.inicio} h) de ${t.cliente?.nombre ?? ""} · ${t.cliente?.telefono ?? ""}.\nEl horario ya estaba tomado o el turno estaba cancelado: devolvé la seña desde Mercado Pago y avisale a la clienta.`);
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const url = new URL(req.url);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.accion === "estado") return json({ configurado: !!TOKEN });
    if (body.accion === "crear") return await crear(String(body.turno_id ?? ""), String(body.volver ?? ""));
    // Aviso de Mercado Pago: ?type=payment&data.id=123  ó  cuerpo { type:"payment", data:{ id } }
    const tipo = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? body.type ?? body.topic;
    const id = url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? body.data?.id ?? "";
    if (tipo === "payment" && id) return await webhook(String(id));
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});
