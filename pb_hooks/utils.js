// Funciones compartidas de los hooks (Argentina = UTC-3 fijo, sin horario de verano)
const OFFSET_MS = 3 * 60 * 60 * 1000;
const MARGEN_MIN = 60; // no ofrecer turnos que empiezan en menos de 60 minutos

function aMin(hhmm) { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; }
function aHHMM(min) { return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); }
function parseFecha(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  return { y: +m[1], mo: +m[2], d: +m[3] };
}
// ms UTC del minuto "min" del día local f
function msLocal(f, min) { return Date.UTC(f.y, f.mo - 1, f.d, 0, 0, 0) + min * 60000 + OFFSET_MS; }
function parseDB(s) { return new Date(String(s).replace(" ", "T")).getTime(); }
function aDB(ms) { return new Date(ms).toISOString().replace("T", " "); }

function ajustes(app) {
  const r = app.findRecordsByFilter("ajustes", "id != ''", "", 1, 0)[0];
  let h = {};
  try { h = JSON.parse(r.getString("horarios") || "{}") || {}; } catch (_) {}
  return {
    rec: r, horarios: h,
    intervalo: r.getInt("intervalo") || 30,
    dias: r.getInt("dias_adelante") || 21,
    webhook: r.getString("webhook_avisos"),
  };
}

// Devuelve { ok, error, slots: ["09:00", ...], servicio }
function disponibilidad(app, servicioId, fechaStr) {
  const f = parseFecha(fechaStr);
  if (!f) return { ok: false, error: "Fecha inválida" };
  let serv;
  try { serv = app.findRecordById("servicios", servicioId); } catch (_) { return { ok: false, error: "Servicio inválido" }; }
  if (!serv.getBool("activo") || !serv.getBool("reservable")) return { ok: false, error: "Ese servicio no se reserva online" };
  const dur = serv.getInt("duracion") || 60;
  const cfg = ajustes(app);

  const ahora = Date.now();
  const inicioDia = msLocal(f, 0), finDia = msLocal(f, 24 * 60);
  const hoyLocal = new Date(ahora - OFFSET_MS);
  const hoyMs = Date.UTC(hoyLocal.getUTCFullYear(), hoyLocal.getUTCMonth(), hoyLocal.getUTCDate()) + OFFSET_MS;
  if (inicioDia < hoyMs || inicioDia > hoyMs + cfg.dias * 86400000) return { ok: true, slots: [], servicio: serv };

  const dow = new Date(Date.UTC(f.y, f.mo - 1, f.d)).getUTCDay();
  const rangos = cfg.horarios[String(dow)] || [];
  if (!rangos.length) return { ok: true, slots: [], servicio: serv };

  const ocupado = [];
  app.findRecordsByFilter("turnos", "inicio < {:b} && fin > {:a} && estado != 'cancelado'", "", 0, 0, { a: aDB(inicioDia), b: aDB(finDia) })
    .forEach((t) => ocupado.push([parseDB(t.getString("inicio")), parseDB(t.getString("fin"))]));
  app.findRecordsByFilter("bloqueos", "desde < {:b} && hasta > {:a}", "", 0, 0, { a: aDB(inicioDia), b: aDB(finDia) })
    .forEach((t) => ocupado.push([parseDB(t.getString("desde")), parseDB(t.getString("hasta"))]));

  const slots = [];
  rangos.forEach((r) => {
    const d = aMin(r.desde), h = aMin(r.hasta);
    for (let m = d; m + dur <= h; m += cfg.intervalo) {
      const ini = msLocal(f, m), fin = ini + dur * 60000;
      if (ini < ahora + MARGEN_MIN * 60000) continue;
      if (ocupado.some(([a, b]) => ini < b && fin > a)) continue;
      slots.push(aHHMM(m));
    }
  });
  return { ok: true, slots, servicio: serv, dur, f };
}

module.exports = { disponibilidad, ajustes, msLocal, aMin, aDB, parseFecha };
