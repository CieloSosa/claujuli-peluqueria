/// <reference path="../pb_data/types.d.ts" />

// QR editables: /cj/turnos y /cj/wsp redirigen a lo que diga la tabla "links" (se cambia desde el panel)
routerAdd("GET", "/cj/{slug}", (e) => {
  const slug = e.request.pathValue("slug");
  let destino = "/";
  try { destino = $app.findFirstRecordByData("links", "slug", slug).getString("destino") || "/"; } catch (_) {}
  e.response.header().set("Cache-Control", "no-store");
  return e.redirect(302, destino);
});

// Horarios libres para un servicio y un día
routerAdd("GET", "/api/claujuli/disponibilidad", (e) => {
  const u = require(`${__hooks}/utils.js`);
  const q = e.request.url.query();
  const r = u.disponibilidad($app, q.get("servicio"), q.get("fecha"));
  if (!r.ok) return e.json(400, { error: r.error });
  return e.json(200, { slots: r.slots });
});

// Reserva pública
routerAdd("POST", "/api/claujuli/reservar", (e) => {
  const u = require(`${__hooks}/utils.js`);
  const body = e.requestInfo().body || {};
  const nombre = String(body.nombre || "").trim();
  const tel = String(body.telefono || "").replace(/[^\d+]/g, "");
  if (nombre.length < 2 || nombre.length > 60) return e.json(400, { error: "Poné tu nombre" });
  if (tel.replace(/\D/g, "").length < 8 || tel.length > 20) return e.json(400, { error: "Revisá el teléfono" });

  let creado = null, error = null;
  $app.runInTransaction((tx) => {
    const r = u.disponibilidad(tx, String(body.servicio || ""), String(body.fecha || ""));
    if (!r.ok) { error = r.error; return; }
    const hora = String(body.hora || "");
    if (r.slots.indexOf(hora) < 0) { error = "Ese horario ya no está disponible, elegí otro"; return; }
    const ini = u.msLocal(r.f, u.aMin(hora));
    const t = new Record(tx.findCollectionByNameOrId("turnos"));
    t.load({
      nombre, telefono: tel, servicio: r.servicio.id,
      inicio: u.aDB(ini), fin: u.aDB(ini + r.dur * 60000),
      estado: "confirmado", origen: "web",
    });
    tx.save(t);
    creado = { id: t.id, servicio: r.servicio.getString("nombre"), fecha: body.fecha, hora };
  });
  if (error) return e.json(409, { error });
  return e.json(200, creado);
}, $apis.bodyLimit(4096));

// Aviso de turno nuevo (web o panel) a n8n, si está configurado en Ajustes
onRecordAfterCreateSuccess((e) => {
  e.next();
  try {
    const u = require(`${__hooks}/utils.js`);
    const cfg = u.ajustes($app);
    if (!cfg.webhook) return;
    const t = e.record;
    let serv = "";
    try { serv = $app.findRecordById("servicios", t.getString("servicio")).getString("nombre"); } catch (_) {}
    $http.send({
      url: cfg.webhook, method: "POST", timeout: 10,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tipo: "turno_nuevo", id: t.id, nombre: t.getString("nombre"), telefono: t.getString("telefono"),
        servicio: serv, inicio: t.getString("inicio"), fin: t.getString("fin"), origen: t.getString("origen"),
      }),
    });
  } catch (err) { console.log("aviso turno falló:", err); }
}, "turnos");
