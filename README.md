# Loto Pharelio V2 · Contabilidad para empresas

## Uso en esta laptop

Abrí **Loto Pharelio V2** desde el escritorio o ejecutá [Abrir Loto Pharelio V2.cmd](Abrir%20Loto%20Pharelio%20V2.cmd). El iniciador verifica PostgreSQL y el esquema, arranca la web si hace falta y abre [localhost en el puerto 4174](http://localhost:4174/). Ingresá como **maestro** con la contraseña que tenías al copiar los libros.

La V1 sigue separada en el puerto 4173. **Elegí una sola versión para registrar movimientos.** Cada una conserva sus propios datos, usuarios, cambios de contraseña y cierres. Ningún cambio se sincroniza con la otra ni con FoxPro. La opción de consulta histórica muestra la fotografía importada.

- [Guía de uso](docs/funciones.md) con partidas, catálogo, cierres, conciliación, auxiliares, T12, estados financieros, impresión y exportación.
- [Preparación para Vercel y Supabase](docs/despliegue.md) con configuración, migraciones, límites y validación antes del cambio de plataforma.

## Arquitectura

| Componente | Responsabilidad |
| --- | --- |
| `src/app` | Next.js App Router con React y TypeScript para el acceso, arranque del cliente y rutas de API en Node.js |
| `src/ui` | Interfaz contable modular en JavaScript, estilos, impresión y generación local de archivos. Conserva el flujo de trabajo de la versión original |
| `src/domain` | Reglas contables compartidas, cálculos en centavos, mayores, arrastres, cierres y modelos de reporte |
| `src/server` | Autenticación, permisos, transacciones, lectura y reconstrucción de ejercicios |
| `supabase/migrations` | Esquema privado PostgreSQL, restricciones, índices, vista de movimientos y políticas de acceso por fila |
| `tools` | Herramientas de Windows para instalar, iniciar, respaldar, copiar, verificar y probar la versión local |

Cada organización agrupa empresas. La cuenta maestra tiene acceso a todas las de su organización. Los demás usuarios requieren permiso por empresa. La API valida el origen y la sesión, establece la organización y el usuario dentro de la transacción y utiliza el rol restringido `loto_api`. El servidor conserva una huella del token de sesión. En el navegador se entrega una cookie HttpOnly.

PostgreSQL guarda una base inicial por ejercicio en `loto.seeds`, los cambios ordenados en `loto.changes`, resúmenes en `loto.years` y una fila por comprobante en `loto.entries`. La vista `loto.movements` expone las líneas. Al guardar, el servidor bloquea la empresa afectada, comprueba la revisión y un identificador de operación, aplica las reglas y actualiza las vistas de consulta dentro de la misma transacción. Si la revisión cambió, recargá antes de reintentar. La numeración se valida en el servidor.

## Operación y respaldo

- La web y PostgreSQL solo escuchan en `127.0.0.1`, puertos 4174 y 55432. El iniciador no instala servicios de Windows ni programa tareas.
- El directorio privado es `%LOCALAPPDATA%\LotoPharelioV2`. Contiene el clúster en `data`, los binarios en `pgsql`, la configuración de instalación y los registros `web.log` y `postgres.log`. El archivo `.env.local` del proyecto sirve únicamente a esta instalación.
- Para respaldar con el motor activo, ejecutá `npm run db:backup` desde esta carpeta. Genera un archivo con `pg_dump` en la subcarpeta privada `backups` y revisa su índice. Incluye información contable y credenciales derivadas. Conservá una copia en un medio cifrado separado de la laptop. La comprobación del índice por sí sola no garantiza una restauración.
- Para ensayar la recuperación, creá otra base vacía en una instancia aislada con los mismos roles. Usá `pg_restore --exit-on-error --single-transaction --dbname=BASE_VACIA ARCHIVO.dump` con la conexión del propietario. Revisá los saldos y cantidades antes de cualquier cambio de destino. Nunca restaures encima de los libros en uso.
- Para detener la V2, guardá el trabajo, cerrá sus pestañas y ejecutá `.\tools\stop.ps1` en PowerShell. Para volver a abrirla usá el acceso directo. Si el navegador no conecta, revisá los registros y la disponibilidad de los puertos.
- Git controla el código. Las bases, respaldos, claves, exportaciones y el archivo de entorno local están excluidos. No subás la carpeta completa en un ZIP.

## Reconstrucción en Windows desde el código

Esta laptop ya tiene la instalación preparada. Los pasos siguientes son para una instalación nueva con la V1 disponible.

1. Instalá Node.js 26 y descargá los [binarios oficiales de PostgreSQL 17 para Windows x64](https://www.enterprisedb.com/download-postgresql-binaries). Verificá el SHA-256 publicado. Extraé las carpetas `pgsql/bin`, `pgsql/lib` y `pgsql/share` dentro del directorio privado anterior.
2. En la raíz del proyecto, ejecutá `npm ci`, `npm run db:local` y `npm run db:migrate`. Se generan claves aleatorias y se crea la base `loto_v2`. El archivo de ejemplo explica las variables.
3. Para la carga inicial autorizada ejecutá `npm run db:copy -- "../Folio"` **solo sobre un destino vacío**. El proceso abre SQLite en modo de consulta, exige las dos empresas y una sola cuenta maestra, compara los ejercicios reconstruidos en ambos modos y confirma la transacción solo si coinciden. Importa el verificador local de la contraseña y omite sesiones. La actividad de acceso de la V2 empieza en la copia. Los eventos contables anteriores se conservan.
4. Ejecutá `node tools/verify-copy.mjs "../Folio"` antes de capturar nuevos movimientos. La comparación usa el rol de la web. Una vez que los datos diverjan, las diferencias serán esperables.
5. Ejecutá `npm run build` y `npm run local`. Para desarrollar, detené la versión compilada y usá `npm run db:local` y `npm run dev`. Ambos modos web utilizan el mismo puerto. Evitá hacer pruebas con los libros en uso.

SQLite solo interviene en la transferencia, la verificación del origen y las pruebas de referencia. La aplicación puede operar con PostgreSQL aunque la carpeta original esté desconectada.

## Pruebas

| Comando | Alcance |
| --- | --- |
| `npm run check` | Validación de TypeScript |
| `npm test` | Casos contables sintéticos en memoria |
| `npm run test:reference` | Regresión con lectura del histórico privado de esta instalación. Ejecuta las modificaciones en memoria |
| `npm run test:integration` | Requiere la compilación y PostgreSQL local. Crea una base temporal aleatoria, inicia el servidor en el puerto 4184 y elimina solo esa base al terminar |
| `npm run build` | Compilación de producción de Next.js. Detené la web antes de recompilar |

Para cambiar el esquema, agregá una migración SQL con una nueva marca de tiempo. El migrador local comprueba la huella de los archivos ya aplicados. El repositorio usa la rama `main` y se creó sin un destino remoto.
