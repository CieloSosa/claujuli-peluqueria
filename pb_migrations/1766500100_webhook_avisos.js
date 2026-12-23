/// <reference path="../pb_data/types.d.ts" />
// Conecta los avisos de turno nuevo con el flujo de n8n (si todavía no hay uno cargado)
migrate((app) => {
  const r = app.findRecordsByFilter("ajustes", "id != ''", "", 1, 0)[0];
  if (r && !r.getString("webhook_avisos")) {
    r.set("webhook_avisos", "https://n8n.agenciasunsky.com/webhook/claujuli/turno-nuevo-q7m4");
    app.save(r);
  }
}, (app) => {});
