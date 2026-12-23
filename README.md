# App Rectificaciones Paci

Portal de clientes y panel interno para gestionar órdenes de trabajo de una rectificadora de motores.

## Documentación funcional

Consulta [Funcionalidades de la aplicación y base de datos](./docs/funcionalidades-app-y-base-de-datos.md)
para ver los perfiles, flujos, tablas, relaciones y políticas de seguridad
documentados.

## Desarrollo local

1. Copia `.env.example` a `.env` y completa las credenciales públicas del proyecto Supabase.
2. Instala dependencias con `npm install`.
3. Inicia el servidor con `npm run dev`.

## Validación y compilación

- `npm run lint`
- `npm run build`

La carpeta generada para publicación es `dist`.

## Supabase

Ejecuta los archivos SQL de `supabase/migrations` en orden por nombre desde el SQL Editor del proyecto. La app depende de Supabase Auth, Postgres RLS y Storage para las fotos de las órdenes.

No agregues claves `service_role` ni otros secretos al frontend. Las variables `VITE_*` se incluyen en el código público compilado; protege el acceso a los datos con políticas RLS.
