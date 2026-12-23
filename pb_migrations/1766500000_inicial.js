/// <reference path="../pb_data/types.d.ts" />
// Estructura inicial de Clau Juli: ajustes, servicios, galería, links de QR, turnos y días cerrados.
const ADMIN = "@request.auth.id != '' && @request.auth.collectionName = 'users'";

migrate((app) => {
  // Solo el panel puede crear usuarios (nada de registro público)
  const users = app.findCollectionByNameOrId("users");
  users.createRule = null;
  users.listRule = "id = @request.auth.id";
  users.viewRule = "id = @request.auth.id";
  app.save(users);

  const ajustes = new Collection({
    type: "base", name: "ajustes",
    listRule: "", viewRule: "", createRule: null, updateRule: ADMIN, deleteRule: null,
    fields: [
      { name: "nombre", type: "text", required: true },
      { name: "subtitulo", type: "text" },
      { name: "frase", type: "text" },
      { name: "promo", type: "text" },
      { name: "direccion", type: "text" },
      { name: "mapa", type: "url" },
      { name: "instagram", type: "text" },
      { name: "aviso", type: "text" },          // texto corto arriba (ej: "Atendemos con y sin turno")
      { name: "horarios", type: "json" },       // {"1":[{"desde":"09:00","hasta":"13:00"}], ...} 0=domingo
      { name: "intervalo", type: "number" },    // cada cuántos minutos se ofrecen turnos
      { name: "dias_adelante", type: "number" },// hasta cuántos días adelante se puede reservar
      { name: "webhook_avisos", type: "url" },  // n8n: aviso de turno nuevo (vacío = apagado)
    ],
  });
  app.save(ajustes);

  const servicios = new Collection({
    type: "base", name: "servicios",
    listRule: "activo = true || " + ADMIN, viewRule: "activo = true || " + ADMIN,
    createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "nombre", type: "text", required: true },
      { name: "detalle", type: "text" },
      { name: "precio", type: "number" },
      { name: "mostrar_precio", type: "bool" },
      { name: "duracion", type: "number", required: true, min: 5 },
      { name: "reservable", type: "bool" },
      { name: "foto", type: "file", maxSelect: 1, maxSize: 8000000, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      { name: "orden", type: "number" },
      { name: "activo", type: "bool" },
    ],
  });
  app.save(servicios);

  const galeria = new Collection({
    type: "base", name: "galeria",
    listRule: "", viewRule: "", createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "foto", type: "file", required: true, maxSelect: 1, maxSize: 8000000, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      { name: "titulo", type: "text" },
      { name: "orden", type: "number" },
    ],
  });
  app.save(galeria);

  const links = new Collection({
    type: "base", name: "links",
    listRule: ADMIN, viewRule: ADMIN, createRule: null, updateRule: ADMIN, deleteRule: null,
    fields: [
      { name: "slug", type: "text", required: true },
      { name: "nombre", type: "text" },
      { name: "destino", type: "text", required: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_links_slug ON links (slug)"],
  });
  app.save(links);

  const turnos = new Collection({
    type: "base", name: "turnos",
    listRule: ADMIN, viewRule: ADMIN, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "nombre", type: "text", required: true },
      { name: "telefono", type: "text" },
      { name: "servicio", type: "relation", collectionId: servicios.id, maxSelect: 1 },
      { name: "inicio", type: "date", required: true },
      { name: "fin", type: "date", required: true },
      { name: "estado", type: "select", maxSelect: 1, values: ["confirmado", "atendido", "cancelado", "no_vino"] },
      { name: "origen", type: "select", maxSelect: 1, values: ["web", "panel", "sin_turno"] },
      { name: "notas", type: "text" },
      { name: "created", type: "autodate", onCreate: true },
    ],
  });
  app.save(turnos);

  const bloqueos = new Collection({
    type: "base", name: "bloqueos",
    listRule: ADMIN, viewRule: ADMIN, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "desde", type: "date", required: true },
      { name: "hasta", type: "date", required: true },
      { name: "motivo", type: "text" },
    ],
  });
  app.save(bloqueos);

  // ---- Datos iniciales (del folleto) ----
  const a = new Record(ajustes);
  a.load({
    nombre: "Clau & Juli",
    subtitulo: "Peluquería · Estilismo & Belleza",
    frase: "Estilismo & Belleza en Potrero de los Funes. Reservá tu turno en un minuto desde el celular.",
    promo: "Promo: lavado + corte $15.000",
    direccion: "Los Molles 450, Potrero de los Funes, San Luis",
    aviso: "Atendemos con y sin turno",
    horarios: {},          // los carga tu mamá en el panel
    intervalo: 30,
    dias_adelante: 21,
  });
  app.save(a);

  const lista = ["Corte de pelo", "Lavado", "Tintura", "Claritos", "Mechitas", "Balayage", "Alisado", "Keratina", "Iluminación"];
  lista.forEach((n, i) => {
    const r = new Record(servicios);
    r.load({ nombre: n, duracion: 60, reservable: true, activo: true, orden: i + 1, mostrar_precio: false });
    app.save(r);
  });
  const dep = new Record(servicios);
  dep.load({ nombre: "Depilación con cera", detalle: "Rostro y cuerpo", duracion: 30, reservable: true, activo: true, orden: 10 });
  app.save(dep);
  const promo = new Record(servicios);
  promo.load({ nombre: "Lavado + corte", detalle: "Promo", precio: 15000, mostrar_precio: true, duracion: 60, reservable: true, activo: true, orden: 0 });
  app.save(promo);

  [["turnos", "QR de turnos", "/reservar/"],
   ["wsp", "QR de WhatsApp", "https://wa.me/5491161718772"]].forEach(([s, n, d]) => {
    const r = new Record(links);
    r.load({ slug: s, nombre: n, destino: d });
    app.save(r);
  });
}, (app) => {
  ["bloqueos", "turnos", "links", "galeria", "servicios", "ajustes"].forEach((n) => {
    try { app.delete(app.findCollectionByNameOrId(n)); } catch (_) {}
  });
});
