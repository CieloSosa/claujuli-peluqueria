# Base de datos y funciones (Supabase)

Proyecto Supabase: `peluqueria-clau-juli`. **Acá no hay claves.** Los secretos (token de Mercado Pago, etc.) viven solo en Supabase > Edge Functions > Secrets.

## Historial de migraciones aplicadas (en orden)
`esquema_inicial_peluqueria`, `endurecer_funciones`, `claves_api`, `sena_mercadopago`, `sena_transferencia`,
`comprobantes_transferencia`, `a_codigos_y_limite_intentos`, `a2_cancelar_registra_fallos`, `b_c_antiabuso_auditoria`.
En `migrations/` están guardadas las de seguridad (A, B y C). Las anteriores están en el historial de Supabase
(Dashboard > Database > Migrations). Para tener una copia completa de todo el esquema, con el CLI de Supabase:
`supabase link --project-ref <ref>` y `supabase db dump -f supabase/esquema_completo.sql` (no incluye datos).

## Tablas (todas con RLS)
- `config` (una fila, jsonb): datos del sitio. Lectura pública, escritura solo admin.
- `turnos`: reservas. Solo admin lee y escribe; el público usa funciones.
- `bloqueos`: horarios bloqueados. Lectura pública, escritura admin.
- `admins`: mails con permiso de administración (hoy solo la dueña).
- `ajustes_privados`: webhook y destinatario de los avisos por mail. Solo admin.
- `api_keys`: claves de la API/MCP (solo el hash SHA-256). Solo admin.
- `auditoria`: quién cambió el estado/pago de un turno y cuándo; avisos fallidos. Solo admin lee.
- `intentos_codigo`, `reservas_ip`: control de abuso. Sin acceso directo (RLS sin políticas).

## Funciones públicas (SECURITY DEFINER, con search_path fijo)
`ocupados`, `reservar_turno`, `buscar_turnos_cliente`, `cancelar_turno_cliente`, `estado_turno`, `elegir_transferencia`, `soy_admin`.
Internas (sin acceso público): `limitar_reservas`, `chequear_intentos`, `anotar_fallo`, `ip_cliente`, `enviar_aviso`, `trg_*`, `bloquear_registro`.

## Protecciones activas
- Códigos de turno de 6 caracteres; 10 búsquedas/cancelaciones fallidas en 15 min bloquean a esa conexión.
- Máximo 6 reservas por hora por conexión y 20 reservas pendientes de pago a la vez.
- Registro de cuentas cerrado por trigger en `auth.users` (solo mails de `admins`).
- Auditoría de cambios de estado y aviso "DEVOLVER SEÑA" al cancelar con seña cobrada.

## Edge Functions
`pago` (Mercado Pago; verifica el pago contra la API de MP) y `gestion` (API REST + MCP con claves). Código en `functions/`.
Se publican con el MCP de Supabase o `supabase functions deploy`.
