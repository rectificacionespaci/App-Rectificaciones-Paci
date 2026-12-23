# Funcionalidades de la aplicación y base de datos

## Alcance y fuente

Este documento describe las funcionalidades que aparecen en el código del
repositorio y el esquema que se puede confirmar a partir de
`supabase/migrations/`. No es una inspección en vivo del proyecto de Supabase:
las tablas base `usuarios`, `ordenes_trabajo` e `historial_estados` no se crean
en estas migraciones, por lo que su definición original y las políticas
adicionales configuradas directamente en Supabase pueden diferir de las
inferidas aquí.

## Perfiles de usuario

- **Administrador (`admin`)**: accede al panel interno, registra órdenes para
  clientes existentes, actualiza estados, gestiona las fotos y crea módulos
  para el panel; puede asignar el rol `admin` a otros usuarios registrados.
- **Operario (`operario`)**: utiliza el panel interno y las funciones de taller
  habilitadas por las políticas de la base.
- **Cliente (`cliente`)**: se registra y consulta el avance, las novedades y
  las fotos de las órdenes que el taller le asignó. No crea ni edita órdenes
  ni carga fotos.

El acceso se hace con correo y contraseña mediante Supabase Auth. La aplicación
carga el perfil de `public.usuarios` asociado al usuario autenticado y deriva
al panel interno o al portal del cliente según `rol`. Desde el ingreso se puede
solicitar un enlace de recuperación por correo y definir una nueva contraseña.

## Funcionalidades de la aplicación

### Acceso y registro

1. Ingreso de personal y clientes con correo electrónico y contraseña.
2. Registro de clientes con nombre, correo, contraseña y teléfono opcional.
3. Confirmación por correo cuando la configuración de Supabase la requiere.
4. Cierre de sesión.
5. Restricción de acceso si el perfil no tiene un rol admitido por la
   aplicación.

### Panel interno del taller

1. Resumen de órdenes que se muestran, órdenes en proceso y órdenes listas para
   retirar.
2. Listado ordenado por fecha de ingreso, con filtro por estado.
3. Selección de una ficha de cliente existente o registro de un particular o
   empresa, con posibilidad de vincularla a una cuenta del portal.
4. Creación y edición de órdenes con motor, patente o serie, trabajo solicitado,
   presupuesto estimado y observaciones internas.
5. Búsqueda parcial de órdenes por cliente, motor, patente/serie o trabajo
   solicitado; los criterios ingresados se combinan como coincidencias posibles.
6. Actualización del estado de una orden y registro del cambio en el historial.
   Al marcarla como entregada, se actualiza la fecha de entrega real.
7. Despliegue de la galería y carga de fotos “Antes” o “Después”, con nota
   opcional.
8. Consulta de la ficha vigente y acceso desde cada orden a “Clasificar cliente”
   o “Editar cliente” para clasificarla como particular o empresa y completar
   sus datos, incluso si la orden aún no tiene una ficha enlazada.
9. Visualización de datos del cliente cuando está disponible la relación con
   `usuarios`; el listado tiene una consulta alternativa sin esa relación.
10. Resumen configurable desde el icono de la llave, con tarjetas de órdenes
    cargadas, en proceso y listas para retirar. Las tarjetas de estado filtran
    rápidamente la lista de órdenes.
11. Al editar una ficha de cliente desde el formulario de órdenes, la ficha se
    muestra antes que el formulario de nueva orden.

### Portal del cliente

1. Selección entre las órdenes asignadas al cliente por el taller.
2. Vista de estado actual, fechas, presupuesto, motor, patente/serie, trabajo
   solicitado y observaciones.
3. Línea de avance con estas etapas:
   `ingresado`, `desarme_y_diagnostico`, `esperando_aprobacion`,
   `en_rectificacion`, `control_calidad`, `listo_para_retirar` y `entregado`.
4. Novedades derivadas del historial de cambios: se consultan hasta 20 cambios
   recientes y se muestran hasta cinco en el menú de notificaciones. Son
   notificaciones dentro del portal, no avisos por correo, SMS o push.
5. Suscripción en tiempo real a cambios de las órdenes propias y recarga de
   información del portal.
6. Galería de fotos asociadas a la orden activa.

### Fotos

- Los archivos se cargan al bucket privado `ordenes-fotos`.
- La ruta del archivo organiza primero el UUID de la orden y luego la etapa:
  `<orden-uuid>/antes/<archivo>` o `<orden-uuid>/despues/<archivo>`.
- Para mostrar fotos se solicitan URLs firmadas con una duración de una hora.
- Solo el personal del taller carga fotos antes y después; los clientes pueden
  ver las fotos asociadas a sus órdenes.

## Modelo de datos

### `public.usuarios`

Perfil vinculado a Supabase Auth. La migración de portal define un trigger que
crea el perfil al registrarse un usuario nuevo y le asigna el rol inicial
`cliente`.

Campos que usa el código o las migraciones:

| Campo | Uso conocido |
| --- | --- |
| `id` | UUID de usuario; debe corresponder a `auth.users.id`. |
| `email` | Correo para acceso, búsqueda y presentación. |
| `nombre` | Nombre mostrado y búsqueda de clientes. |
| `telefono` | Teléfono opcional y búsqueda de clientes. |
| `rol` | `admin`, `operario` o `cliente`. |

La migración no define la tabla completa ni sus tipos/defaults originales; esta
lista describe los campos observados en el código y SQL.

### `public.ordenes_trabajo`

Tabla base referenciada por la aplicación y las migraciones, pero no creada por
los archivos SQL versionados.

| Campo | Uso conocido |
| --- | --- |
| `id` | UUID usado para identificar órdenes y relacionar fotos e historial. |
| `codigo_seguimiento` | Código legible que se muestra en los paneles. |
| `cliente_id` | UUID opcional del perfil dueño de la orden; si existe, habilita el acceso al portal. |
| `cliente_ficha_id` | UUID opcional de la ficha compartida en `clientes_taller`. |
| `cliente_nombre`, `cliente_telefono` | Datos del cliente guardados en la orden. |
| `vehiculo_motor`, `motor_marca_modelo` | Descripción del motor. |
| `patente_o_serie` | Identificador opcional del motor o vehículo. |
| `trabajo_solicitado` | Descripción del trabajo requerido. |
| `estado` | Etapa del flujo de trabajo. |
| `presupuesto_estimado` | Importe opcional estimado. |
| `observaciones` | Notas internas del taller. |
| `fecha_ingreso` | Fecha usada para ordenar las órdenes y mostrar el ingreso. |
| `fecha_entrega_estimada` | Fecha de entrega estimada que ve el cliente. |
| `fecha_entrega_real` | Fecha asignada al cambiar a `entregado`. |

Relación de datos observada: `cliente_id` apunta al usuario/cliente y
`ordenes_trabajo.id` es referenciado por las fotos y el historial.

### `public.clientes_taller`

La migración `20261223120200_clientes_y_edicion_ordenes.sql` agrega fichas
compartidas para particulares y empresas. Las cuentas de cliente existentes se
importan como fichas pendientes de clasificar y completar; las cuentas nuevas
se vinculan automáticamente.

| Campo | Uso |
| --- | --- |
| `id` | UUID de la ficha. |
| `usuario_id` | Cuenta opcional de `usuarios`; habilita el portal para sus órdenes. |
| `tipo_cliente` | `particular`, `empresa` o `NULL` mientras se completa una ficha antigua. |
| `nombre`, `apellido`, `dni`, `email`, `telefono`, `direccion` | Datos de un particular. |
| `razon_social`, `cuit`, `direccion`, `representante` | Datos de una empresa. |
| `created_at`, `updated_at` | Fechas de creación y última edición. |

Las órdenes enlazan con esta ficha para mostrar siempre los datos vigentes. Las
fichas internas sin cuenta pueden tener órdenes, pero esas órdenes no aparecen
en el portal del cliente hasta vincular una cuenta.

La migración `20261223120300_validar_email_cliente.sql` evita registrar una
segunda ficha con el mismo correo, sin distinguir mayúsculas ni espacios
externos. Al vincular una cuenta existente a una ficha interna, las órdenes de
esa cuenta se asocian también a la ficha.

### `public.historial_estados`

Tabla base consultada por los paneles y escrita por el panel del taller; no se
crea en las migraciones incluidas.

| Campo | Uso conocido |
| --- | --- |
| `id` | Identificador del cambio mostrado como novedad. |
| `orden_id` | Orden cuyo estado cambió. |
| `estado_anterior` | Estado previo al cambio. |
| `estado_nuevo` | Nuevo estado. |
| `cambiado_por` | UUID del perfil que hizo el cambio. |
| `created_at` | Fecha del cambio y orden de novedades. |

El portal del cliente limita la lectura a cambios de sus propias órdenes
mediante una política RLS definida en la migración.

### `public.modulos_gestion`

La migración `20261223120000_modulos_gestion.sql` crea esta tabla para guardar
los módulos adicionales del panel interno.

| Campo | Tipo / regla |
| --- | --- |
| `id` | UUID, clave primaria, generado por `gen_random_uuid()`. |
| `nombre` | Texto no nulo; único sin distinguir mayúsculas y espacios externos. |
| `created_at` | Fecha/hora no nula, por defecto `now()`. |

El personal del taller puede leer los módulos. Solo el rol `admin` puede crear
y eliminar módulos; la migración `20261223120100_modulos_gestion_eliminar.sql`
agrega el permiso de eliminación mediante RLS. El módulo Órdenes de trabajo es
parte del panel y no se modifica desde esta lista; al abrir un módulo adicional
se muestra el aviso «Módulo en desarrollo» y una opción para volver al menú.

### `public.orden_fotos`

Creada por las migraciones. Sus columnas son:

| Campo | Tipo / regla |
| --- | --- |
| `id` | UUID, clave primaria, generado por `gen_random_uuid()`. |
| `orden_id` | UUID no nulo; referencia a `ordenes_trabajo.id`, con borrado en cascada. |
| `tipo` | Texto no nulo; admite `antes` o `despues`. |
| `storage_path` | Texto no nulo y único; ruta del archivo en Storage. |
| `nota` | Texto opcional. |
| `subido_por` | UUID opcional; referencia a `usuarios.id`. |
| `created_at` | Fecha/hora no nula, por defecto `now()`. |

### Supabase Storage

- Bucket: `ordenes-fotos`.
- Las migraciones lo crean como **privado**.
- La tabla `storage.objects` contiene los objetos; `orden_fotos.storage_path`
  relaciona cada registro con el archivo almacenado.

## Seguridad y permisos documentados en las migraciones

Las migraciones habilitan RLS y documentan políticas para estos casos:

- **Perfiles**: cada usuario autenticado puede leer su propio perfil e insertar
  su perfil inicial solo con rol `cliente`. El personal de taller puede leer
  perfiles mediante la función `public.es_personal_taller()`. Solo los
  administradores pueden promover otros perfiles mediante la función
  `public.promover_usuario_a_admin()`.
- **Módulos de gestión**: el personal de taller puede leer los módulos y solo
  los perfiles `admin` pueden crear y eliminar módulos, mediante RLS.
- **Órdenes del cliente**: el cliente puede leer sus órdenes, pero no crearlas,
  editarlas ni borrarlas. Una política restrictiva reserva las escrituras al
  personal incluso si existieran otras políticas permisivas.
- **Personal del taller**: puede leer, crear y editar órdenes y fichas de
  clientes mediante la función `public.es_personal_taller()`.
- **Fotos**: el cliente solo puede leer fotos de sus órdenes. El personal puede
  leer y cargar fotos; las políticas restrictivas impiden que clientes las
  inserten, editen o borren.
- **Historial del cliente**: puede leer cambios únicamente cuando pertenecen a
  una orden propia.

La migración `20261223120400_cliente_solo_lectura_ordenes.sql` elimina los
permisos de solicitudes y fotos de clientes y reserva las escrituras al
personal de taller. Debe aplicarse en Supabase para que la restricción también
se cumpla en la base de datos, no solo en la interfaz.

## Configuración y ejecución

- Cliente Supabase: `src/lib/supabase.js`.
- Variables requeridas: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
- En Supabase Auth, configura **URL Configuration / Redirect URLs** para incluir
  los orígenes locales utilizados (por ejemplo `http://127.0.0.1:5173` y
  `http://localhost:5173`) y el dominio desplegado, para que los enlaces de
  recuperación puedan volver a la aplicación.
- `.env.example` contiene los nombres y valores de ejemplo; no se debe publicar
  la clave `service_role` ni otros secretos en el frontend.
- Las migraciones de `supabase/migrations/` deben ejecutarse en orden
  cronológico sobre el proyecto Supabase.
- Construcción de producción: `npm run build`; salida estática en `dist/`.
- Despliegue Vite estático: comando `npm run build`, directorio de salida
  `dist`, con las dos variables `VITE_*` configuradas en el entorno de
  despliegue.

## Fuera del alcance actual observado

- No se ve en el código integración para pagos, facturación, comunicación
  externa por WhatsApp/SMS/correo ni notificaciones push.
- La documentación de este repositorio no verifica el estado real de las tablas,
  buckets, políticas o valores de entorno del proyecto Supabase remoto.
