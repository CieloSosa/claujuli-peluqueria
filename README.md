# Peluquería Clau&Juli — sitio con turnos online y panel de administración

Base: [bruma-estudio](https://github.com/carolinalobo-dev/bruma-estudio) (React + TypeScript + Vite), adaptada a la marca.
`sistema-peluqueria` se evaluó y se descartó como base (ver notas abajo).

## Correr
```
npm install
npm run dev      # http://localhost:5173
npm test         # lógica de disponibilidad de turnos
npm run build    # genera dist/
```

## Qué hay
- **Sitio público** (`/`): servicios y precios, equipo, trabajos, contacto + mapa, promo, WhatsApp, "atendemos con y sin turno".
- **Reserva online** (`/#/reservar`): servicio → profesional → día/hora libre → datos. Código de reserva, Google Calendar, .ics.
- **Mis turnos** (`/#/mis-turnos`): buscar por código o teléfono y cancelar (hasta 24 h antes).
- **Panel** (`/#/admin`, con PIN): Agenda, Clientes, Métricas, **Servicios y precios**, **Equipo y horarios**, **Fotos**, **Datos y links**, **Avisos de turnos**, **Puesta a punto** (checklist), Seguridad y respaldo.

## Datos y acceso (Supabase, proyecto `peluqueria-clau-juli`, región São Paulo)
- Tablas: `config` (sitio, pública de lectura), `turnos` (solo admin), `bloqueos`, `ajustes_privados` (webhook y mail de avisos, solo admin), `admins`.
- Público: ve solo horarios ocupados (`ocupados`) y reserva con `reservar_turno` (valida superposiciones y limita 3 turnos próximos por teléfono). "Mis turnos" usa `buscar_turnos_cliente` y `cancelar_turno_cliente` (24 h).
- Admin: cuenta de Supabase Auth cuyo mail esté en la tabla `admins`. Fotos en Storage (bucket público `fotos`).
- Variables: `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (la clave publicable es pública por diseño; la seguridad está en RLS).
- Agregar otro administrador: `insert into public.admins (email) values ('mail@gmail.com');` y que cree su cuenta en el login.

## Avisos al Gmail
Trigger en `turnos` → webhook de Google Apps Script (`apps-script/avisos.gs`, pegado en la cuenta de Claudia) → mail. Se configura en Panel → Avisos.

## Datos provisorios
Horarios de atención/profesionales, duraciones de servicios, coordenadas del mapa, fotos (Unsplash de relleno), precios (salvo la promo de $15.000).
