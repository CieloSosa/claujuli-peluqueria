/**
 * Avisos push a la app instalada de la peluquería.
 *   POST { accion: "clave" }                                   -> { publica }  (clave pública VAPID; se crea sola la primera vez)
 *   POST { accion: "enviar", titulo, cuerpo, url } + header x-push-token  -> manda la notificación a todos los celulares suscriptos
 * La clave privada y el token viven solo en la tabla push_claves (sin acceso público).
 */
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info, x-push-token", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function claves() {
  const { data } = await sb.from("push_claves").select("*").eq("id", 1).single();
  if (data && data.publica) return data;
  const k = webpush.generateVAPIDKeys();
  await sb.from("push_claves").update({ publica: k.publicKey, privada: k.privateKey }).eq("id", 1).eq("publica", "");
  const { data: d2 } = await sb.from("push_claves").select("*").eq("id", 1).single();
  return d2;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const k = await claves();
    if (body.accion === "clave") return json({ publica: k.publica });
    if (body.accion !== "enviar") return json({ error: "Acción desconocida" }, 400);
    if (!k.token || req.headers.get("x-push-token") !== k.token) return json({ error: "No autorizado" }, 401);

    webpush.setVapidDetails("mailto:avisos@qr.agenciasunsky.store", k.publica, k.privada);
    const { data: subs } = await sb.from("push_suscripciones").select("*");
    const url = typeof body.url === "string" && body.url.startsWith("/") ? body.url : "/#/admin";
    const payload = JSON.stringify({ titulo: String(body.titulo ?? "Peluquería").slice(0, 120), cuerpo: String(body.cuerpo ?? "").slice(0, 240), url });
    let enviados = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" });
        enviados++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_suscripciones").delete().eq("endpoint", s.endpoint);
        else console.error("push", code);
      }
    }
    return json({ ok: true, enviados });
  } catch (e) {
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});
