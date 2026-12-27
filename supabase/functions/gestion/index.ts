/**
 * Gestión de Peluquería Clau&Juli por API REST y MCP.
 *   REST:  {URL}/v1/...        (OpenAPI en {URL}/v1/openapi.json)
 *   MCP:   {URL}/mcp           (Streamable HTTP, JSON-RPC)
 * Auth: clave de API (Authorization: Bearer cj_..., cabecera x-api-key, o ?key=cj_...).
 * Alcances de la clave: "lectura" < "turnos" < "admin".
 * Las claves se crean y revocan en el panel (Integraciones); acá solo se guarda su hash SHA-256.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = `${Deno.env.get("SUPABASE_URL")}/functions/v1/gestion`;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TZ = "America/Argentina/Buenos_Aires";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, content-type, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class ErrorApi extends Error { constructor(m: string, public status = 400) { super(m); } }

// ---------- utilidades ----------
const aMin = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const aHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
function ahora() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { hoy: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
const sumarDias = (iso: string, n: number) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10);
const esFecha = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const esHora = (s: unknown) => typeof s === "string" && /^\d{2}:\d{2}$/.test(s);
const pick = (o: Record<string, unknown>, claves: string[]) => Object.fromEntries(claves.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const durEf = (s: { duracion: number }) => (s.duracion > 0 ? s.duracion : 30);

// deno-lint-ignore no-explicit-any
type Cfg = any;
async function leerCfg(): Promise<Cfg> {
  const { data, error } = await sb.from("config").select("data").eq("id", 1).maybeSingle();
  if (error) throw new ErrorApi(error.message, 500);
  if (!data?.data?.negocio) throw new ErrorApi("El sitio todavía no fue configurado desde el panel.", 409);
  return data.data;
}
async function guardarCfg(cfg: Cfg) {
  const { error } = await sb.from("config").upsert({ id: 1, data: cfg, actualizado: new Date().toISOString() });
  if (error) throw new ErrorApi(error.message, 500);
}

function horariosLibres(fecha: string, servicio: Cfg, prof: Cfg, turnos: Cfg[], bloqueos: Cfg[], anticipacion: number) {
  const { hoy, min } = ahora();
  if (fecha < hoy || !servicio.profesionales.includes(prof.id)) return [];
  const dur = durEf(servicio);
  const ocup: [number, number][] = [
    ...turnos.filter((t) => t.profesional_id === prof.id && t.fecha === fecha).map((t): [number, number] => [aMin(t.inicio), aMin(t.fin)]),
    ...bloqueos.filter((b) => b.profesional_id === prof.id && b.fecha === fecha).map((b): [number, number] => [aMin(b.inicio), aMin(b.fin)]),
  ];
  const out: string[] = [];
  for (const [d, h] of (prof.horario?.[diaSemana(fecha)] ?? []) as [string, string][]) {
    for (let s = aMin(d); s + dur <= aMin(h); s += 30) {
      if (fecha === hoy && s < min + anticipacion) continue;
      if (ocup.some(([a, b]) => a < s + dur && s < b)) continue;
      out.push(aHHMM(s));
    }
  }
  return out;
}
async function ocupadosDe(fecha: string) {
  const [t, b] = await Promise.all([
    sb.from("turnos").select("profesional_id,fecha,inicio,fin,estado,expira_en").eq("fecha", fecha).neq("estado", "cancelado"),
    sb.from("bloqueos").select("profesional_id,fecha,inicio,fin").eq("fecha", fecha),
  ]);
  const vivos = (t.data ?? []).filter((x) => !(x.estado === "pendiente_pago" && new Date(x.expira_en) < new Date()));
  return { turnos: vivos, bloqueos: b.data ?? [] };
}

// ---------- herramientas ----------
type Prop = { type: string; description?: string; enum?: string[]; items?: unknown };
interface Herramienta {
  name: string; description: string; scope: "lectura" | "turnos" | "admin"; method: "GET" | "POST" | "PATCH" | "DELETE"; path: string;
  props: Record<string, Prop>; required?: string[]; run: (a: Record<string, unknown>) => Promise<unknown>;
}
const S = (description: string): Prop => ({ type: "string", description });
const ESTADOS = ["confirmado", "atendido", "ausente", "cancelado"];

const HERRAMIENTAS: Herramienta[] = [
  { name: "listar_servicios", description: "Lista los servicios con precio (0 = 'consultar'), duración en minutos (0 = no informada), categoría y quiénes los realizan.", scope: "lectura", method: "GET", path: "/v1/servicios", props: {},
    run: async () => (await leerCfg()).servicios.map((s: Cfg) => pick(s, ["id", "nombre", "categoria", "precio", "duracion", "descripcion", "activo", "promo", "profesionales"])) },
  { name: "listar_profesionales", description: "Lista las profesionales con sus horarios (día 0=domingo … 6=sábado, franjas [inicio, fin]) y si están visibles / reservables.", scope: "lectura", method: "GET", path: "/v1/profesionales", props: {},
    run: async () => (await leerCfg()).profesionales.map((p: Cfg) => pick(p, ["id", "nombre", "rol", "bio", "visible", "reservable", "horario"])) },
  { name: "obtener_negocio", description: "Datos del negocio: nombre, dirección, teléfono, WhatsApp, Instagram, horarios, promo vigente.", scope: "lectura", method: "GET", path: "/v1/negocio", props: {},
    run: async () => { const { fotos: _f, ...n } = (await leerCfg()).negocio; return n; } },
  { name: "consultar_disponibilidad", description: "Horarios libres para un servicio en una fecha (YYYY-MM-DD). Si no se indica profesional, devuelve los de todas las que reciben reservas.", scope: "lectura", method: "GET", path: "/v1/disponibilidad",
    props: { servicio_id: S("id del servicio"), fecha: S("YYYY-MM-DD"), profesional_id: S("opcional") }, required: ["servicio_id", "fecha"],
    run: async (a) => {
      if (!esFecha(a.fecha)) throw new ErrorApi("fecha inválida (YYYY-MM-DD).");
      const cfg = await leerCfg();
      const serv = cfg.servicios.find((s: Cfg) => s.id === a.servicio_id && s.activo);
      if (!serv) throw new ErrorApi("Servicio no encontrado.", 404);
      const profs = cfg.profesionales.filter((p: Cfg) => (a.profesional_id ? p.id === a.profesional_id : p.reservable !== false));
      const { turnos, bloqueos } = await ocupadosDe(a.fecha as string);
      return { fecha: a.fecha, servicio: serv.nombre, duracion_min: durEf(serv), horarios: profs.map((p: Cfg) => ({
        profesional_id: p.id, profesional: p.nombre, horas: horariosLibres(a.fecha as string, serv, p, turnos, bloqueos, cfg.negocio.anticipacionMin ?? 0) })) };
    } },
  { name: "listar_turnos", description: "Lista turnos (con datos de la clienta). Por defecto, de hoy a 7 días. Filtros: desde, hasta, estado, buscar (nombre, teléfono o código).", scope: "lectura", method: "GET", path: "/v1/turnos",
    props: { desde: S("YYYY-MM-DD"), hasta: S("YYYY-MM-DD"), estado: { type: "string", enum: ESTADOS }, buscar: S("nombre, teléfono o código CJ-XXXX") },
    run: async (a) => {
      const { hoy } = ahora();
      const desde = esFecha(a.desde) ? a.desde as string : hoy, hasta = esFecha(a.hasta) ? a.hasta as string : sumarDias(desde, 7);
      let q = sb.from("turnos").select("*").gte("fecha", desde).lte("fecha", hasta).order("fecha").order("inicio").limit(300);
      if (a.estado) q = q.eq("estado", a.estado as string);
      if (a.buscar) { const t = String(a.buscar).replace(/[,()%]/g, " ").trim(); q = q.or(`codigo.ilike.%${t}%,cliente->>nombre.ilike.%${t}%,cliente->>telefono.ilike.%${t}%`); }
      const [{ data, error }, cfg] = await Promise.all([q, leerCfg()]);
      if (error) throw new ErrorApi(error.message, 500);
      return (data ?? []).map((t) => ({ id: t.id, codigo: t.codigo, fecha: t.fecha, inicio: t.inicio, fin: t.fin, estado: t.estado, origen: t.origen, cliente: t.cliente,
        servicio: cfg.servicios.find((s: Cfg) => s.id === t.servicio_id)?.nombre ?? t.servicio_id, profesional: cfg.profesionales.find((p: Cfg) => p.id === t.profesional_id)?.nombre ?? t.profesional_id }));
    } },
  { name: "crear_turno", description: "Reserva un turno. Valida que el horario esté libre. Si no se indica profesional, asigna la primera disponible. Avisa por mail a la peluquería.", scope: "turnos", method: "POST", path: "/v1/turnos",
    props: { servicio_id: S("id del servicio"), fecha: S("YYYY-MM-DD"), inicio: S("HH:MM (de consultar_disponibilidad)"), nombre: S("nombre de la clienta"), telefono: S("teléfono con código de área"), email: S("opcional"), notas: S("opcional"), profesional_id: S("opcional") },
    required: ["servicio_id", "fecha", "inicio", "nombre", "telefono"],
    run: async (a) => {
      if (!esFecha(a.fecha) || !esHora(a.inicio)) throw new ErrorApi("fecha u hora inválida.");
      const cfg = await leerCfg();
      const serv = cfg.servicios.find((s: Cfg) => s.id === a.servicio_id && s.activo);
      if (!serv) throw new ErrorApi("Servicio no encontrado.", 404);
      const { turnos, bloqueos } = await ocupadosDe(a.fecha as string);
      const candidatas = cfg.profesionales.filter((p: Cfg) => (a.profesional_id ? p.id === a.profesional_id : p.reservable !== false));
      const prof = candidatas.find((p: Cfg) => horariosLibres(a.fecha as string, serv, p, turnos, bloqueos, a.profesional_id ? 0 : cfg.negocio.anticipacionMin ?? 0).includes(a.inicio as string));
      if (!prof) throw new ErrorApi("Ese horario no está disponible. Consultá la disponibilidad y elegí otro.", 409);
      const fin = aHHMM(aMin(a.inicio as string) + durEf(serv));
      const { data, error } = await sb.rpc("reservar_turno", { p: { servicio_id: serv.id, profesional_id: prof.id, fecha: a.fecha, inicio: a.inicio, fin, confirmado: true,
        cliente: { nombre: a.nombre, telefono: a.telefono, email: a.email, notas: a.notas } } });
      if (error) throw new ErrorApi(error.message, 409);
      return { id: data.id, codigo: data.codigo, fecha: data.fecha, inicio: data.inicio, fin: data.fin, servicio: serv.nombre, profesional: prof.nombre, estado: data.estado };
    } },
  { name: "cambiar_estado_turno", description: "Cambia el estado de un turno (confirmado, atendido, ausente, cancelado). 'turno' es el id o el código CJ-XXXX.", scope: "turnos", method: "PATCH", path: "/v1/turnos/:turno",
    props: { turno: S("id o código del turno"), estado: { type: "string", enum: ESTADOS } }, required: ["turno", "estado"],
    run: async (a) => {
      if (!ESTADOS.includes(a.estado as string)) throw new ErrorApi("estado inválido.");
      const t = String(a.turno).trim();
      const esId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t);
      const { data, error } = await sb.from("turnos").update({ estado: a.estado }).eq(esId ? "id" : "codigo", esId ? t : t.toUpperCase()).select("codigo,fecha,inicio,estado");
      if (error) throw new ErrorApi(error.message, 500);
      if (!data?.length) throw new ErrorApi("Turno no encontrado.", 404);
      return data[0];
    } },
  { name: "listar_bloqueos", description: "Lista los horarios bloqueados (desde hoy).", scope: "lectura", method: "GET", path: "/v1/bloqueos", props: {},
    run: async () => (await sb.from("bloqueos").select("*").gte("fecha", ahora().hoy).order("fecha")).data ?? [] },
  { name: "bloquear_horario", description: "Bloquea un rango horario de una profesional (no se ofrece para reservar).", scope: "turnos", method: "POST", path: "/v1/bloqueos",
    props: { profesional_id: S("id"), fecha: S("YYYY-MM-DD"), inicio: S("HH:MM"), fin: S("HH:MM"), motivo: S("opcional") }, required: ["profesional_id", "fecha", "inicio", "fin"],
    run: async (a) => {
      if (!esFecha(a.fecha) || !esHora(a.inicio) || !esHora(a.fin) || aMin(a.fin as string) <= aMin(a.inicio as string)) throw new ErrorApi("fecha u horas inválidas.");
      const { data, error } = await sb.from("bloqueos").insert({ profesional_id: a.profesional_id, fecha: a.fecha, inicio: a.inicio, fin: a.fin, motivo: a.motivo ?? "Bloqueado" }).select().single();
      if (error) throw new ErrorApi(error.message, 500);
      return data;
    } },
  { name: "quitar_bloqueo", description: "Elimina un bloqueo por id.", scope: "turnos", method: "DELETE", path: "/v1/bloqueos/:id", props: { id: S("id del bloqueo") }, required: ["id"],
    run: async (a) => { const { error } = await sb.from("bloqueos").delete().eq("id", a.id as string); if (error) throw new ErrorApi(error.message, 500); return { ok: true }; } },
  { name: "actualizar_servicio", description: "Edita un servicio: nombre, categoria, precio (0 = consultar), duracion (0 = no mostrar), descripcion, activo, promo, profesionales (lista de ids).", scope: "admin", method: "PATCH", path: "/v1/servicios/:id",
    props: { id: S("id del servicio"), nombre: { type: "string" }, categoria: { type: "string" }, precio: { type: "number" }, duracion: { type: "number" }, descripcion: { type: "string" }, activo: { type: "boolean" }, promo: { type: "string" }, profesionales: { type: "array", items: { type: "string" } } }, required: ["id"],
    run: async (a) => {
      const cfg = await leerCfg(); const i = cfg.servicios.findIndex((s: Cfg) => s.id === a.id);
      if (i < 0) throw new ErrorApi("Servicio no encontrado.", 404);
      const c = pick(a, ["nombre", "categoria", "precio", "duracion", "descripcion", "activo", "promo", "profesionales"]);
      if ((c.precio !== undefined && !(Number(c.precio) >= 0)) || (c.duracion !== undefined && !(Number(c.duracion) >= 0))) throw new ErrorApi("precio/duracion inválidos.");
      cfg.servicios[i] = { ...cfg.servicios[i], ...c }; await guardarCfg(cfg); return cfg.servicios[i];
    } },
  { name: "crear_servicio", description: "Crea un servicio nuevo.", scope: "admin", method: "POST", path: "/v1/servicios",
    props: { nombre: { type: "string" }, categoria: { type: "string" }, precio: { type: "number" }, duracion: { type: "number" }, descripcion: { type: "string" } }, required: ["nombre", "categoria"],
    run: async (a) => {
      const cfg = await leerCfg();
      const base = String(a.nombre).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "servicio";
      let id = base, n = 2; while (cfg.servicios.some((s: Cfg) => s.id === id)) id = `${base}-${n++}`;
      const s = { id, nombre: a.nombre, categoria: a.categoria, precio: Number(a.precio ?? 0), duracion: Number(a.duracion ?? 0), descripcion: a.descripcion ?? "", imagen: "", activo: true,
        profesionales: cfg.profesionales.map((p: Cfg) => p.id) };
      cfg.servicios.push(s); await guardarCfg(cfg); return s;
    } },
  { name: "actualizar_profesional", description: "Edita una profesional: nombre, rol, bio, visible (aparece en el sitio), reservable (se puede elegir al reservar), horario.", scope: "admin", method: "PATCH", path: "/v1/profesionales/:id",
    props: { id: S("id"), nombre: { type: "string" }, rol: { type: "string" }, bio: { type: "string" }, visible: { type: "boolean" }, reservable: { type: "boolean" }, horario: { type: "object", description: "{ '2': [['09:00','13:00']], ... } día 0=domingo" } }, required: ["id"],
    run: async (a) => {
      const cfg = await leerCfg(); const i = cfg.profesionales.findIndex((p: Cfg) => p.id === a.id);
      if (i < 0) throw new ErrorApi("Profesional no encontrada.", 404);
      cfg.profesionales[i] = { ...cfg.profesionales[i], ...pick(a, ["nombre", "rol", "bio", "visible", "reservable", "horario"]) }; await guardarCfg(cfg); return cfg.profesionales[i];
    } },
  { name: "actualizar_negocio", description: "Edita datos del negocio: slogan, descripcion, direccion, telefono, whatsapp, email, instagram, facebook, avisoSinTurno, anuncio (franja de promo; vacío la oculta), horarios ([{dias,horas}]), anticipacionMin, diasReserva.", scope: "admin", method: "PATCH", path: "/v1/negocio",
    props: { slogan: { type: "string" }, descripcion: { type: "string" }, direccion: { type: "string" }, telefono: { type: "string" }, whatsapp: { type: "string" }, email: { type: "string" }, instagram: { type: "string" }, facebook: { type: "string" },
      avisoSinTurno: { type: "string" }, anuncio: { type: "string" }, horarios: { type: "array", items: { type: "object" } }, anticipacionMin: { type: "number" }, diasReserva: { type: "number" } },
    run: async (a) => {
      const cfg = await leerCfg();
      cfg.negocio = { ...cfg.negocio, ...pick(a, ["slogan", "descripcion", "direccion", "telefono", "whatsapp", "email", "instagram", "facebook", "avisoSinTurno", "anuncio", "horarios", "anticipacionMin", "diasReserva"]) };
      await guardarCfg(cfg); const { fotos: _f, ...n } = cfg.negocio; return n;
    } },
];

// ---------- autenticación ----------
async function sha256(t: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function autenticar(req: Request, url: URL): Promise<string[]> {
  const h = req.headers.get("authorization");
  const clave = (h?.toLowerCase().startsWith("bearer ") ? h.slice(7) : null) ?? req.headers.get("x-api-key") ?? url.searchParams.get("key");
  if (!clave) throw new ErrorApi("Falta la clave de API.", 401);
  const { data } = await sb.from("api_keys").select("id,scopes").eq("hash", await sha256(clave.trim())).eq("activa", true).maybeSingle();
  if (!data) throw new ErrorApi("Clave de API inválida o revocada.", 401);
  void sb.from("api_keys").update({ ultimo_uso: new Date().toISOString() }).eq("id", data.id).then(() => {});
  return data.scopes as string[];
}
const permite = (scopes: string[], need: string) =>
  scopes.includes("admin") || (scopes.includes("turnos") && need !== "admin") || (scopes.includes("lectura") && need === "lectura");

async function ejecutar(h: Herramienta, args: Record<string, unknown>, scopes: string[]) {
  if (!permite(scopes, h.scope)) throw new ErrorApi(`Esta clave no tiene permiso '${h.scope}'.`, 403);
  for (const r of h.required ?? []) if (args[r] === undefined || args[r] === "") throw new ErrorApi(`Falta el campo '${r}'.`);
  return await h.run(args);
}

// ---------- OpenAPI ----------
function openapi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const h of HERRAMIENTAS) {
    const p = h.path.replace(/:(\w+)/g, "{$1}"); const enPath = [...h.path.matchAll(/:(\w+)/g)].map((m) => m[1]);
    const op: Record<string, unknown> = { operationId: h.name, summary: h.description, security: [{ bearer: [] }], responses: { "200": { description: "OK" } } };
    const params = enPath.map((n) => ({ name: n, in: "path", required: true, schema: { type: "string" } }));
    if (h.method === "GET") for (const [k, v] of Object.entries(h.props)) if (!enPath.includes(k)) params.push({ name: k, in: "query", required: !!h.required?.includes(k), schema: v } as never);
    op.parameters = params;
    if (h.method === "POST" || h.method === "PATCH") op.requestBody = { content: { "application/json": { schema: { type: "object", properties: Object.fromEntries(Object.entries(h.props).filter(([k]) => !enPath.includes(k))),
      required: (h.required ?? []).filter((r) => !enPath.includes(r)) } } } };
    (paths[p] ??= {})[h.method.toLowerCase()] = op;
  }
  return { openapi: "3.1.0", info: { title: "Peluquería Clau&Juli — gestión", version: "1.0.0", description: "Turnos, servicios, precios y datos del negocio." }, servers: [{ url: BASE }], paths,
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } } };
}

// ---------- MCP (JSON-RPC sobre HTTP) ----------
async function mcp(req: Request, scopes: string[]) {
  if (req.method !== "POST") return new Response("Método no permitido", { status: 405, headers: CORS });
  const msg = await req.json().catch(() => null);
  if (!msg) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400);
  const resp = async (m: Cfg) => {
    const id = m.id;
    if (id === undefined) return null; // notificación
    const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
    switch (m.method) {
      case "initialize": return ok({ protocolVersion: m.params?.protocolVersion ?? "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "peluqueria-clau-juli", version: "1.0.0" },
        instructions: "Gestión de Peluquería Clau&Juli (Potrero de los Funes, San Luis, Argentina). Para reservar: consultar_disponibilidad y luego crear_turno. Precios en pesos argentinos; precio 0 significa 'consultar'. Pedí confirmación a la persona antes de cancelar turnos o cambiar precios." });
      case "ping": return ok({});
      case "tools/list": return ok({ tools: HERRAMIENTAS.filter((h) => permite(scopes, h.scope)).map((h) => ({ name: h.name, description: h.description,
        inputSchema: { type: "object", properties: h.props, required: h.required ?? [] } })) });
      case "tools/call": {
        const h = HERRAMIENTAS.find((x) => x.name === m.params?.name);
        if (!h) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Herramienta desconocida" } };
        try { return ok({ content: [{ type: "text", text: JSON.stringify(await ejecutar(h, m.params?.arguments ?? {}, scopes), null, 2) }] }); }
        catch (e) { return ok({ isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : "Error" }] }); }
      }
      default: return { jsonrpc: "2.0", id, error: { code: -32601, message: "Método no soportado" } };
    }
  };
  if (Array.isArray(msg)) { const r = (await Promise.all(msg.map(resp))).filter(Boolean); return r.length ? json(r) : new Response(null, { status: 202, headers: CORS }); }
  const r = await resp(msg);
  return r ? json(r) : new Response(null, { status: 202, headers: CORS });
}

// ---------- servidor ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const ruta = (url.pathname.replace(/^.*?\/gestion/, "") || "/").replace(/\/+$/, "") || "/";
  try {
    if (ruta === "/" ) return json({ servicio: "Peluquería Clau&Juli — gestión", rest: `${BASE}/v1`, openapi: `${BASE}/v1/openapi.json`, mcp: `${BASE}/mcp` });
    if (ruta === "/v1/openapi.json") return json(openapi());
    const scopes = await autenticar(req, url);
    if (ruta === "/mcp") return await mcp(req, scopes);
    for (const h of HERRAMIENTAS) {
      if (h.method !== req.method) continue;
      const m = ruta.match(new RegExp("^" + h.path.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"));
      if (!m) continue;
      const args: Record<string, unknown> = { ...Object.fromEntries(url.searchParams), ...(req.method === "POST" || req.method === "PATCH" ? await req.json().catch(() => ({})) : {}), ...(m.groups ?? {}) };
      delete args.key;
      return json(await ejecutar(h, args, scopes));
    }
    return json({ error: "Ruta no encontrada" }, 404);
  } catch (e) {
    if (e instanceof ErrorApi) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Error interno" }, 500);
  }
});
