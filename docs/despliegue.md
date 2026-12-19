# Despliegue futuro en Vercel y Supabase

El entorno activo es local. Esta guía describe la preparación del primer ensayo en la nube. No se configuraron una cuenta remota, un despliegue ni una copia en Internet.

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS y cookie| W[Next.js en Vercel]
  W --> A[API Node.js]
  A -->|Identidad| S[Supabase Auth]
  A -->|TLS y rol loto_api| P[Pool de transacciones]
  P --> D[(PostgreSQL privado)]
```

## 1. Preparar una base de ensayo

1. Creá un proyecto Supabase separado para pruebas, con PostgreSQL 15 o posterior. Creá un rol de aplicación `loto_api` con LOGIN, sin superusuario, creación de bases o roles, ni bypass de RLS. Asignale una contraseña aleatoria por un canal privado. Usá una cuenta de administración distinta para las migraciones.
2. Aplicá en orden los archivos de [migraciones](../supabase/migrations) como propietario. Usá la conexión directa o el pool de sesión para tareas administrativas. Mantené `loto` fuera de los esquemas expuestos por la Data API y sin permisos para `anon` o `authenticated`. El navegador usa exclusivamente la API de Next.js.
3. En Supabase Auth creá y verificá la identidad que ocupará el rol maestro. Deshabilitá el registro público si el acceso es por invitación. Guardá en `loto.users` su UID y correo. Sustituí los valores del ejemplo antes de ejecutar el SQL con el propietario.

```sql
insert into loto.users(org, name, auth_id, email)
values ('organizacion-prueba', 'maestro', '<UID_DE_AUTH>'::uuid, '<CORREO_VERIFICADO>');
```

4. Al ingresar con **maestro** y la contraseña de esa identidad, el sistema pide crear la primera empresa si la organización está vacía. Para los demás usuarios, creá sus identidades en Supabase Auth y vinculalas por UID y correo en **Empresas y usuarios**. La API valida la identidad con [getUser](https://supabase.com/docs/reference/javascript/auth-getuser), comprueba la sesión, los permisos y el estado local del usuario. Cuando vence el token se solicita un nuevo ingreso.

## 2. Preparar el proyecto web

Cuando se autorice publicar, creá un repositorio privado nuevo y vinculá solamente el código de esta versión. Revisá los archivos controlados antes del primer envío. Nunca agregués las variables de entorno locales, los datos contables, la carpeta de PostgreSQL ni sus respaldos.

En Vercel seleccioná Next.js con la raíz donde se encuentra `package.json`. Usá `npm ci` y `npm run build` con el [runtime de Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) compatible con el proyecto. El frontend y la API se despliegan juntos. La compilación no inicializa bases ni copia archivos de esta laptop.

Todas las variables siguientes se configuran del lado del servidor. Mantené valores y bases distintas para pruebas y producción. Ninguna requiere el prefijo `NEXT_PUBLIC_`.

| Variable | Configuración |
| --- | --- |
| `AUTH_MODE` | `supabase` |
| `APP_ORIGIN` | Origen HTTPS exacto del dominio que usarán los usuarios, sin ruta ni barra final. Usá un dominio estable por entorno |
| `LOTO_ORG` | La misma organización que la fila maestra. Un despliegue administra una organización con varias empresas |
| `DATABASE_URL` | URL PostgreSQL del pool de transacciones con el rol `loto_api`. Sin parámetros de consulta. Codificá los caracteres especiales de la contraseña |
| `SUPABASE_URL` | URL HTTPS del proyecto Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Clave publicable del proyecto para Supabase Auth. El sistema no necesita la clave de servicio |
| `PG_CA_BASE64` | Certificado de CA en PEM codificado en base64 cuando se requiera para verificar el servidor. Mantené activa la validación TLS |

Para el pool compartido, tomá el host de **Connect → Transaction pooler**. El formato de la conexión es `postgresql://loto_api.REF:CLAVE_CODIFICADA@HOST:6543/postgres`. La API abre hasta dos conexiones por instancia remota. Las consultas usan parámetros sin nombres de sentencias preparadas y el contexto de acceso dura una transacción. Consultá las [opciones de conexión de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).

## 3. Validar antes de pasar los libros

- Con datos ficticios, comprobá login, cierre de sesión, usuarios suspendidos, permisos entre empresas, corrección y eliminación por maestro, cierre mensual, reportes y exportaciones. Confirmá que `/api/perfil` exige autenticación y que `/api/salud` responde. Esta última ruta identifica la web, por sí sola no verifica la base.
- Probá cortes de conexión y reintentos. Una operación repetida con el mismo identificador y contenido debe producir un único comprobante. Dos escrituras distintas con la misma revisión deben generar un conflicto.
- Medí latencia, tamaño de las respuestas, consumo de conexiones y tiempo de escritura con la carga esperada. Las lecturas devuelven un ejercicio por solicitud y el motor reconstruye el historial de la empresa al guardar. Para volúmenes mayores conviene paginar los movimientos y materializar cortes por ejercicio antes de que el historial sea demasiado grande. Revisá los [límites de Vercel Functions](https://vercel.com/docs/functions/limitations), en particular el de respuestas sin streaming.
- Revisá políticas, permisos del rol, recuperación, retención de respaldos y trazabilidad. Probá una restauración en otro destino. La integración con servicios reales requiere este ensayo.

## 4. Migración de producción pendiente de autorización

Acordá primero la versión que será la fuente definitiva. Si se registraron partidas en paralelo, conciliá esos cambios antes de migrar. Hacé una copia verificable y definí una ventana sin escrituras.

Prepará una transferencia privada y específica de empresas, bases iniciales, comprobantes, cambios y auditoría. Conservá las claves por empresa, revisiones, secuencias y organización de destino. Reasigná permisos solo a identidades confirmadas en Supabase Auth. Excluí sesiones, intentos de ingreso, claves locales y verificadores de contraseña. El archivo de respaldo integral de Windows contiene datos exclusivos de la instalación local y no debe cargarse directamente en Supabase.

Compará cada ejercicio en los dos modos, las partidas y líneas, los saldos por cuenta y centro, la conciliación, los cierres y los correlativos. Habilitá las escrituras en un solo entorno después de aceptar los resultados. Conservá el origen y un plan de retorno que contemple cualquier registro nuevo en la nube.
