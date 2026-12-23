# Clau Juli — app de la peluquería

- Página pública: `/`  ·  Reservas: `/reservar/`  ·  Panel: `/panel/`
- QR editables: `/cj/turnos` y `/cj/wsp` (el destino se cambia en Panel → QR)
- Admin técnico de PocketBase: `/_/`

## Puesta en marcha (cada paso necesita tu sí)
1. DonWeb: registro `A` `qr` → `187.77.254.175`.
2. Repo privado en GitHub con esta carpeta `app/`.
3. Dokploy → nueva aplicación desde ese repo, build "Dockerfile", puerto 8080,
   dominio `qr.agenciasunsky.store` con HTTPS (Let's Encrypt),
   volumen persistente montado en `/pb/pb_data`.
4. Primer arranque: crear el superusuario (`/_/`) y el usuario de tu mamá en la colección `users` (su Gmail).
5. Tu mamá carga horarios en el panel → probar los dos QR con el celular → imprimir.

## Pendiente
- Flujo n8n de avisos: Ajustes → `webhook_avisos` (mail a su Gmail + evento en su Google Calendar).
- Duraciones reales de cada servicio (hoy 60 min de base, depilación 30).
- Fase 3: clientes (fichas, fórmula de color) y caja. Fase 4: WhatsApp automático y reseñas.
