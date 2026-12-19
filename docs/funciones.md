# Loto Pharelio V2 · Contabilidad para empresas

## Acceso local

Abrí **Loto Pharelio V2** desde el escritorio o entrá a [localhost](http://localhost:4174/) si el servidor está activo. Ingresá con el usuario **maestro** y la contraseña que usabas cuando se hizo la copia. La sesión local se comparte entre las pestañas del mismo navegador y vence en ocho horas. Para salir, usá **Cerrar sesión**.

Los nuevos registros quedan en PostgreSQL. La copia es independiente de la aplicación anterior. Usá una sola versión para llevar cada libro. Consultá las [instrucciones de respaldo y operación](../README.md) antes de hacer cambios masivos.

## Reportes

En el menú lateral, pulsá **Reportes** para desplegar **Libro diario**, **Libro mayor**, **Libro auxiliar**, **Balance de comprobación**, **Estados financieros** y **T12**. Volvé a pulsar **Reportes** para ocultar la lista sin salir del informe. En **Estados financieros** podés elegir el estado de resultados, el balance general o el flujo de efectivo.

Usá **Excel** en cualquier reporte para descargar un archivo .xlsx con formato contable en dólares. El símbolo $ queda a la izquierda, los importes se alinean con dos decimales, los negativos se muestran entre paréntesis y el cero se ve como un guion. Podés usar los importes en fórmulas. Las celdas pendientes quedan vacías. Los códigos de cuenta y comprobante conservan sus ceros iniciales. En CSV y TXT se exportan los valores sin formato visual.

## Catálogo de cuentas

En **Libros locales**, el usuario maestro o de registro puede administrar el catálogo de la empresa desde un mes abierto. Si hay un rango de fechas, pulsá **Volver al mes**. En la vista FoxPro y con un usuario de consulta, el catálogo es de solo lectura.

- Seleccioná la descripción o usá las flechas de cuenta anterior y siguiente. Las flechas junto al código expanden o contraen cada rama. La búsqueda por código o nombre conserva las cuentas superiores. Los botones **Expandir todo** y **Contraer todo** cambian la vista. El CSV y la impresión incluyen las filas visibles.
- Usá **Agregar cuenta** o el signo **+** de una agrupadora. Elegí la cuenta de acumulación y completá su prefijo con el resto del código. El nivel y el rubro se calculan automáticamente. Los códigos admiten hasta 14 caracteres, con dígitos y letras mayúsculas.
- Marcá **Cuenta de detalle** para registrar cargos o abonos. Las cuentas de detalle no admiten subcuentas. Desmarcala para crear una agrupadora que acumule el saldo de sus hijas. **Maneja centro de costo** exige seleccionar un centro al registrar un movimiento nuevo en esa cuenta.
- **Modificar** permite ajustar la descripción y el manejo de centro de costo. Una cuenta vacía y sin hijas puede cambiar entre detalle y agrupadora. El código y la cuenta superior quedan bloqueados en este formulario.
- **Eliminar** requiere confirmación. Loto Pharelio protege los rubros principales y bloquea la baja de cuentas con subcuentas, movimientos o saldos, incluso de otros ejercicios. Las altas, cambios y bajas se anotan en la bitácora de la empresa y rigen desde el ejercicio seleccionado en adelante.
- **Saldos mensuales** presenta apertura, cargos, abonos, variación y saldo final de cada mes del ejercicio. Pulsá el código o **Movimientos** para ir al auxiliar.

## Cambiar número de cuenta

Solo el usuario **maestro** puede usar **Administración → Cambiar número de cuenta**. Elegí la empresa, pasá a **Libros locales** y seleccioná un mes abierto sin cierres posteriores.

1. Buscá la cuenta por número o nombre y seleccionala. Puede tener saldo y movimientos.
2. En **Cambiar a**, ingresá un código libre de hasta 14 caracteres. Conservá el prefijo de la cuenta superior. Los rubros principales son fijos. Si elegís una agrupadora, todas sus subcuentas cambian de prefijo. Por ejemplo, al cambiar 11 por 12, la subcuenta 1101 pasa a 1201.
3. Pulsá **Revisar cambio** para ver la empresa, los ejercicios, los números anteriores y nuevos y cuántas partidas y movimientos se verán afectados. **Cancelar** deja todo como estaba.
4. Revisá los códigos, marcá la casilla y pulsá **Confirmar cambio**. Loto Pharelio abre el catálogo con la cuenta seleccionada y registra el cambio en la **Bitácora** del ejercicio desde el que lo hiciste.

El nuevo código aparece en los libros, las partidas y los reportes de todos los ejercicios locales de esa empresa en los que figura la cuenta, incluso en períodos cerrados. Las fechas, los importes, los saldos por centro y los cierres se conservan. Las demás empresas y los archivos de FoxPro quedan intactos.

## Conciliación bancaria manual

1. En **Principal → Conciliación bancaria**, elegí la empresa, el mes y la cuenta de detalle. El saldo contable considera todos los centros. **Ver libro auxiliar** permite consultar la cuenta. Pulsá el número de una partida del período para abrirla.
2. En **Saldo final del banco (USD)** escribí el saldo del extracto a la fecha de corte. Si el banco cerró en cero, ingresá 0.
3. Marcá en **En banco** cada movimiento que figure en el extracto. Usá **Marcar todos** cuando ya se pagó o cobró casi todo y quitá la marca a las excepciones. **Pendientes** muestra solo los renglones que quedan por revisar. Se omiten los movimientos con importe cero.
4. El banco ajustado suma al saldo del extracto los depósitos pendientes y resta los cheques y demás salidas pendientes. La diferencia es el banco ajustado menos el saldo en libros. **Cuadra con pendientes** significa que esa diferencia es cero pero aún hay movimientos en tránsito. Si el banco muestra comisiones u otros movimientos que no están en libros, revisá la diferencia y registrá las partidas que correspondan por separado.
5. Pulsá **Guardar conciliación** para conservar saldo y marcas. En libros locales pueden guardar el usuario maestro y los usuarios de registro. Se registra en la bitácora y se puede revisar un mes cerrado sin reabrirlo, generar asientos ni modificar saldos. En la vista FoxPro y con acceso de consulta solo se puede comparar e imprimir.
6. **Ver reporte**, **Imprimir** en carta, **Excel** y **CSV** muestran el resumen y el detalle de las partidas pendientes. Si todo está marcado aparece únicamente el resumen. La impresión incluye espacios para las firmas.

Para recuperar una conciliación, volvé a elegir la misma cuenta y las mismas fechas. Cada mes completo toma los pendientes del mes inmediatamente anterior guardado, incluso al cambiar de año. Si no se guardó ese mes, se consideran solo los movimientos del período seleccionado. Un rango de fechas distinto del mes completo se guarda por separado y no traslada pendientes. Al corregir partidas o conciliaciones anteriores, revisá los cortes posteriores.

## Consultar y exportar un rango de fechas

1. En **Desde** y **Hasta** escribí las fechas en formato día/mes/año o elegilas con el calendario. Pulsá **Aplicar**. También podés usar **Mes**, **Trimestre** o **Año** según el mes seleccionado. **Mes** o la × del rango recuperan el selector mensual.
2. Se incluyen ambos días según la fecha del encabezado de la partida. Podés cruzar años. El saldo inicial incorpora los movimientos anteriores a la fecha de inicio. El diario, el mayor, el auxiliar y el balance de comprobación muestran los movimientos del intervalo. El estado de resultados suma el intervalo y excluye las liquidaciones. El balance general y el catálogo indican saldos al último día elegido.
3. Pulsá el código o nombre de una cuenta en el reporte para abrir su auxiliar con el mismo período y centro. En el diario, el número abre el comprobante. Desde el auxiliar podés elegir una partida o pulsar **Volver a** para recuperar tu reporte y sus filtros. **Ir a la partida** abre el mes original para trabajar con el comprobante según los permisos.
4. **CSV** e **Imprimir** usan el rango y los filtros del informe. La impresión sigue en tamaño carta. También podés guardar un PDF desde el navegador. El nombre del archivo CSV incluye las dos fechas al aplicar un rango.
5. Los listados de **Partidas**, **Catálogo de cuentas** y **Bitácora** también permiten exportar por fechas. El filtro de bitácora usa el día local en que se registró el evento, independientemente del ejercicio de la partida.

La referencia histórica de FoxPro conserva las diferencias de apertura entre meses. Cuando un rango cruza esas diferencias, el mayor, el auxiliar y la comprobación con saldos las identifican aparte de cargos y abonos. Los libros locales utilizan el arrastre recalculado.

## Revisar el balance de comprobación

Loto Pharelio abre la primera empresa autorizada en **Libros locales**. Elegí un mes y un año en la barra superior. Abrí **Balance de comprobación**. El informe compacto sigue las plantillas `CGRSAL01.FRX` y `CGRSALME.FRX` disponibles en los fuentes de FoxPro. Falta cotejar una impresión del ejecutable habitual.

- El formato inicial muestra cuenta, nombre, saldo inicial, cargos y abonos del mes y saldo actual. Los importes negativos van entre paréntesis. Los totales evitan sumar dos veces una cuenta y sus subcuentas.
- Filtrá por centro y nivel, o usá **Solo detalle**. Marcá **Saldo del mes** para ver también la variación, o **Mensual** para limitar el informe a los movimientos y la variación del mes. **Incluir ceros** agrega las cuentas sin actividad ni saldo. Un centro aislado puede tener contrapartidas en otros centros.
- Pulsá una cuenta para consultar su auxiliar. Usá **CSV** para exportar o **Imprimir** para obtener la versión en papel carta vertical o guardar como PDF desde el navegador.

## Estado de resultados y balance general

En **Estados financieros** elegí el informe y el período en la barra superior. El botón **Imprimir** usa papel carta vertical para los estados individuales y el balance, y carta horizontal para la comparación entre centros. Podés guardar como PDF desde el navegador. **CSV** conserva los importes numéricos y la disposición seleccionada. Pulsá una cuenta para abrir su auxiliar del período elegido.

- **Estado de resultados** muestra por defecto el acumulado desde el primer mes disponible de ese año. **Del mes** limita el cálculo al período seleccionado. La utilidad bruta resta los costos del grupo 40 de los ingresos del 51. La utilidad de operación descuenta el grupo 41. A continuación se incorporan los gastos del 48 y los ingresos del 52.
- **Consolidado** conserva el formato general del estado de resultados. **Por centro de costo** compara los centros en columnas e incluye **Sin centro** y **Consolidado**. Cada línea se asigna según su propio centro, incluso cuando una partida afecta a varios. Los paréntesis representan importes negativos.
- En **Por centro de costo**, elegí un centro en la lista para ver su estado individual. Elegí **Todos los centros** para recuperar las columnas. Al pulsar el importe de una cuenta se abre su auxiliar del centro y período elegidos. El nombre de cuenta y la columna **Consolidado** abren el detalle de todos los centros. **Volver a Estado de resultados** restaura la vista anterior.
- La comparación admite **Acumulado**, **Del mes**, rangos de fechas, **Excel**, **CSV** e impresión. Cuando hay más de seis centros la impresión se divide en bloques y cada uno repite el consolidado general.
- Los renglones de **Reserva legal** e **ISR** quedan vacíos. La utilidad es provisional y no se deducen importes estimados. El informe suma movimientos y excluye los asientos de liquidación de resultados de FoxPro identificados al 31 de diciembre, además de los cierres y reaperturas anuales de Loto Pharelio.
- En **Balance general**, elegí **Reporte** para la vista vertical o **Forma T** para ver activos a la izquierda y pasivo y patrimonio a la derecha. **Incluir ceros** conserva los renglones de la plantilla de referencia sin saldo, incluidos los conceptos del ejemplo sin cuenta vinculada. Estos renglones se muestran con un guion y no crean cuentas. El balance sí incluye la depreciación registrada.
- **Resultado pendiente de cierre** refleja el saldo aún abierto de ingresos menos gastos. Puede incluir un arrastre del ejercicio anterior si ese ejercicio sigue abierto. Cuando se traslada a patrimonio, el balance evita sumarlo de nuevo. Si el activo difiere de pasivo más patrimonio, se muestra la diferencia.

## T12 · Estado de resultados y balance general por mes

En **Reportes → T12** elegí el estado que querés comparar. Un guion indica cero y los importes entre paréntesis son negativos.

- **Estado de resultados** muestra los movimientos de cada mes. La última columna suma el período y la última fila muestra la **utilidad o pérdida antes de reservas e impuestos**. Usa las mismas cuentas y exclusiones de cierre que el estado de resultados.
- **Balance general** muestra saldos al cierre de cada mes. Si el rango termina a mitad de mes, la última columna mensual corta en la fecha elegida. **Variación** resta el saldo previo al primer día del rango al saldo del último día. El patrimonio incluye el resultado pendiente de cierre una sola vez. **Diferencia de balance** compara el activo con el pasivo más patrimonio. Si filtrás por centro, algunas contrapartidas pueden pertenecer a otro centro. También podés abrir esta vista desde **Estados financieros → Balance general → Ver T12** y marcar **Incluir ceros** para ver las cuentas sin saldo.

- **Últimos 12 meses** termina en el mes seleccionado. Por ejemplo, si elegís junio de 2026, abarca julio de 2025 a junio de 2026. Si la empresa tiene menos historia, el informe comienza en el primer mes disponible.
- **Año** y **Trimestre** consultan el ejercicio o el trimestre del mes seleccionado. También podés aplicar fechas exactas, incluso de distintos ejercicios. El informe respeta los días de inicio y fin y el filtro por centro de costo. Si venís de un reporte con fechas ya aplicadas, T12 conserva ese rango.
- Usá la flecha junto al código para abrir o cerrar cada rama del catálogo. **Expandir todo** muestra las subcuentas hasta las de detalle y **Contraer todo** deja los rubros principales y los resultados. Los importes de las cuentas agrupadoras ya incluyen sus subcuentas. Excel, CSV e impresión respetan las filas visibles.
- Pulsá un importe de una cuenta para consultar su auxiliar de ese mes, o su nombre, total o variación para ver todo el intervalo. Con **Volver a T12** recuperás la consulta con las mismas ramas abiertas.
- **Excel** y **CSV** exportan los meses y la última columna del estado. **Imprimir** usa carta horizontal. Para rangos mayores de doce meses, cada bloque de impresión muestra hasta doce meses y repite el total o la variación del período completo.

## Flujo de efectivo por el método indirecto

En **Reportes → Estados financieros → Flujo de efectivo**, elegí **Acumulado**, **Del mes** o aplicá un rango exacto. El informe reúne todos los centros de la empresa. **Detalle por cuenta** abre el desglose de los rubros. Pulsá la cuenta para consultar su auxiliar y **Volver a Flujo de efectivo** para regresar. Podés imprimir en carta vertical y exportar a Excel o CSV.

- **Operación** parte del resultado en libros, sin estimar la reserva legal ni el ISR. Omite el cierre y la reapertura de resultados. Ajusta depreciación, amortización, resultados por venta de activos, operaciones sin efectivo y cambios de activos y pasivos operativos.
- **Inversión** incluye compras y ventas de activos e inversiones con cobro o pago identificado. **Financiación** incluye préstamos, aportes, retiros y dividendos con movimiento de efectivo. Una transferencia interna entre cuentas de efectivo tiene efecto neto cero.
- **Conciliación** compara el efectivo inicial más los tres flujos con el saldo de efectivo del balance general. Los cambios de apertura del histórico de FoxPro y las partidas descuadradas pueden dejar diferencias. El informe muestra la diferencia sin crear ajustes contables.
- En el plan de referencia se toma **1101** como efectivo y equivalentes y **1102** como inversiones a plazo. En el catálogo básico de empresas nuevas, **1102 Bancos** se incluye en efectivo. Los intereses en resultados y las cuentas por pagar a accionistas se incluyen en operación. Revisá la clasificación si un depósito es equivalente de efectivo o si una cuenta de accionistas corresponde a un préstamo.
- En partidas con varias operaciones, el informe separa descripciones que cuadran por separado y bloques consecutivos equilibrados. Solo atribuye a inversión y financiación el importe con pago o cobro identificado en el mismo bloque. Si el pago de una compra a crédito se registra después contra un proveedor, revisá su clasificación. Abrí los comprobantes señalados al pie del informe para verificar la distribución. La coincidencia del saldo de efectivo no garantiza por sí sola la clasificación por actividad.

Referencia para el método indirecto y las tres actividades del estado de flujos de efectivo según la [NIC 7](https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows.html/).

## Diario y mayor

- **Libro diario** sigue la plantilla de impresión de FoxPro `CWLDIA01.FRX`. Agrupa por partida, con fecha, tipo, número, cuenta, nombre, concepto, debe y haber. Muestra totales por partida y por mes. Seleccioná una línea para ver la partida completa.
- **Libro mayor** sigue `CWLMAYOR.FRX`. Muestra cuentas agrupadoras, saldo inicial, cargos, abonos y saldo final. Comienza en el nivel 3 y permite cambiar el nivel o quitar las cuentas en cero. Los totales se calculan solo con el primer nivel.
- **Auxiliar por cuenta** conserva el saldo inicial, los movimientos de la cuenta y el saldo después de cada línea. Podés acceder desde una fila del mayor. Con un centro seleccionado, los totales solo incluyen sus movimientos.

## Libro auxiliar

Entrá en **Reportes → Libro auxiliar** o pulsá una cuenta de otro informe. Los filtros se reflejan en la vista previa y en todas las salidas. El diseño toma como referencia `CGRMOV01.FRX` y `CGRMOVCE.FRX`.

1. Elegí el mes o indicá las fechas **Desde** y **Hasta** y pulsá **Aplicar**. Se incluyen ambos días según la fecha de la partida. Si FoxPro guardó otra fecha en el detalle, la verás junto a la descripción.
2. Elegí **Una cuenta**, **Un rango** o **Todas**. Buscá por código o nombre con la lupa o con la tecla `*` en la cuenta o el centro de costo.
3. Una cuenta agrupadora muestra los movimientos de sus subcuentas. En un rango se incluyen los códigos de detalle desde la cuenta inicial hasta la final. Si el último código es un grupo, incluye sus subcuentas. **Todas** permite **Incluir cuentas sin movimientos**. Los totales de rango y de todas usan únicamente cuentas de detalle.
4. El filtro de centro aplica a la apertura, movimientos y saldo. El primer renglón de cada cuenta muestra el resumen. En los siguientes se lee el comprobante por tipo, centro y número. Pulsá el comprobante para abrir la partida completa.
5. Marcá **Imprimir hora y fecha** si querés incluir el momento de emisión. Usá **Imprimir** para carta vertical, o exportá a **Excel** (.xlsx), **CSV** o **TXT** tabulado. El nombre es opcional. En los archivos se diferencian el resumen, los movimientos y las diferencias de apertura. Para sumar únicamente los movimientos, seleccioná las filas con número de comprobante.

## Imprimir partidas

- Desde una partida abierta, pulsá **Imprimir** para ver el comprobante. **Volver** regresa al detalle. También se puede abrir una partida desde el auxiliar, el diario u otro reporte.
- Desde **Partidas → Imprimir partidas**, elegí el tipo y los números inicial y final, ambos incluidos. Los límites vacíos abarcan todos los números. Se respeta el período, la búsqueda y el centro del listado. Se imprime la partida completa, aun cuando solo una línea corresponde al centro seleccionado. **Imprimir listado** conserva la salida resumida.
- **Legal** es el formato predeterminado tanto para una partida como para un lote. Sigue el modelo de referencia en carta vertical de 8.5 × 11 pulgadas. Incluye empresa, página, tipo y número de partida, fecha y concepto general. La cuadrícula presenta cuenta, descripción, parciales por nivel, cargo y abono. Los totales se calculan una vez por grupo de mayor. Al pie están las tres líneas para firmas. **Incluir concepto de línea** se activa por defecto.
- **Preliminar** conserva la distribución de `CGIPAR01.FRX` con fecha de impresión, página, datos de la partida, concepto general, cinco columnas y total en carta vertical.
- **Papel ½ carta** usa 8.5 × 5.5 pulgadas. Sigue `GENPART.PRG` y `CWIPART1.FRX` con parciales por nivel, cargo y abono desde el nivel 3 del catálogo de referencia, firmas y arrastres entre páginas. **Incluir concepto de línea** permite mostrar la descripción del movimiento junto a su cuenta en este modelo.
- Revisá la vista previa y pulsá **Imprimir**. Elegí la impresora o **Guardar como PDF**, escala de 100 % y desactivá los encabezados y pies automáticos del navegador. La impresora debe admitir el papel seleccionado. Cada partida empieza en una hoja nueva. El prefijo **L·** se conserva solo en las partidas que ya tenían ese prefijo. Los textos largos pueden ocupar varias líneas para conservar el contenido.

## Comparar importes

En **Libros locales**, Loto Pharelio parte del primer mes de cada empresa y recalcula las aperturas desde cada cierre anterior, incluso al pasar de diciembre a enero. Propaga los movimientos por centro y por cuenta superior. Los meses posteriores a la última partida importada del ejercicio quedan disponibles para el registro local. El arrastre continúa hasta que se registre un cierre de resultados.

Con el botón de modo podés pasar a **FoxPro · Solo lectura**. Conserva las aperturas guardadas en el origen. En **Conciliación**, las diferencias pertenecen a esa importación. El saldo de los libros locales puede diferir al rehacer el arrastre. Loto Pharelio no escribe en los DBF ni sincroniza cambios posteriores de FoxPro.

La importación verifica los movimientos mensuales contra SALDOS y SALDOCC. Los períodos posteriores sin partidas se conservan para validación. El árbol de cuentas se reconstruye usando la cuenta superior de FoxPro.

## Partidas por tipo de comprobante

En **Partidas** cada tarjeta muestra cuántos comprobantes coinciden con el período, la búsqueda y el centro de costo. Pulsá una tarjeta para ver sus transacciones completas o **Todas las partidas** para quitar ese filtro. La selección también se usa al imprimir, exportar el listado y abrir **Nueva partida**.

En **Partidas → Tipos de comprobante**, el usuario maestro puede agregar un código de 1 a 6 letras o números y un nombre de hasta 60 caracteres. El sistema evita duplicados y registra el alta en la bitácora. El nuevo tipo está disponible para quienes registran partidas en todos los ejercicios locales de esa empresa. Cada tipo tiene correlativo propio por mes. Los cierres y los datos de FoxPro se conservan.

## Búsqueda de cuentas

Escribí parte del código o del nombre en **Cuenta**. Podés combinar palabras y omitir las tildes. Elegí una coincidencia con un clic o con las flechas y **Enter**. Con un código exacto también podés avanzar con **Tab**. **Escape** restaura la última selección mientras la lista está abierta.

En las partidas solo se ofrecen cuentas de detalle. En el auxiliar y el mayor también podés consultar agrupadoras. La conciliación, el alta de cuentas y el cierre anual limitan la lista a las cuentas válidas para cada operación.

## Partidas y cierres

Al ingresar una partida, escribí los importes en **Debe** y **Haber** con hasta dos decimales. Podés escribir `1234.56` o `1234,56` y pegar valores como `$1,234.56`. Al salir del campo, el importe se muestra en dólares igual que los totales. Al entrar de nuevo, el valor queda listo para editar sin el signo de moneda ni las comas de miles.

Al guardar en Loto Pharelio, el correlativo sigue al número más alto de las partidas importadas y locales de la misma empresa, ejercicio, mes y tipo. La referencia que aparece bajo **Tipo** es una vista previa. Cancelar o fallar la validación no consume el número. Los números faltantes no se rellenan. Una corrección conserva el correlativo original.

En **Partidas**, el usuario maestro puede pulsar el lápiz **Modificar** o la papelera **Eliminar** en la columna **Acciones**. Los dos botones también aparecen al abrir la partida. Están disponibles en **Libros locales** para partidas vigentes de meses abiertos sin cierres posteriores que protejan sus saldos. Incluyen las copias de FoxPro. La vista de origen y los archivos DBF se conservan intactos.

- **Modificar** permite cambiar la fecha dentro del mismo mes, el concepto y los renglones. El tipo y el correlativo se conservan. Al editar el texto de un cheque anulado importado se puede conservar su importe original en cero.
- **Eliminar** pide un motivo y confirmación. La partida sale de los libros activos, se recalculan saldos y reportes y el número queda reservado aunque sea el último de la serie. La bitácora conserva el movimiento y su motivo. Las versiones anteriores permanecen en el historial de la base.
- **Revertir** conserva la partida local y agrega otra con los importes invertidos y su propio número. Las reversiones, las partidas ya revertidas y los asientos de cierre y reapertura están protegidos.
- Si la operación afecta movimientos bancarios, revisá las conciliaciones guardadas de esa cuenta y los cortes posteriores.

La numeración solo se actualiza en los libros locales. El sistema FoxPro no recibe estos cambios y sus nuevas partidas tampoco se importan automáticamente. Si se registran movimientos por separado en ambos sistemas, se pueden asignar números iguales.

 Solo el maestro puede confirmar **Guardar con diferencia**. Si hace falta, quitá una línea vacía. La partida impacta de inmediato en saldos y reportes. Para completarla, abrí **Cierre de libros**, elegí la partida pendiente y usá **Corregir**. También podés revertirla. La bitácora identifica al usuario y el cambio. Una corrección conserva el registro anterior en el historial de eventos.

- **Cerrar mes** solicita un motivo. El sistema controla el saldo de apertura, cargos, abonos, saldo final y partidas pendientes, incluso si dos descuadres se compensan.
- **Revisar cierre anual** permite ver las líneas antes de confirmar. Cuando hay saldos de ingresos o gastos, diciembre debe estar abierto. Loto Pharelio liquida esos saldos por centro al 31 de diciembre y aplica el resultado a la cuenta de patrimonio que elijas, sin centro. Revisá la cuenta propuesta y el importe. Si los saldos ya son cero, bloquea el ejercicio sin duplicar el asiento.
- **Reabrir ejercicio** registra la partida inversa si Loto Pharelio generó una de cierre y recupera las marcas mensuales anteriores. Para afectar un período anterior, reabrí primero los cierres posteriores hechos en Loto Pharelio. Las marcas importadas de FoxPro bloquean la captura en el mes indicado. Los cierres efectuados en Loto Pharelio también protegen los saldos de los meses previos.
- En el último ejercicio, el botón **Crear** seguido del año siguiente habilita doce meses con el catálogo y el arrastre de la empresa. Crear un ejercicio y cerrar el anterior son operaciones independientes.

## Empresas y usuarios

Solo se habilitó **maestro**, con acceso total a todas las empresas. **Empresas y usuarios** permite cambiar la contraseña y administrar altas, permisos o suspensiones. Las cuentas de **Consulta** pueden ver, imprimir y exportar. **Consulta y registro** permite además crear cuentas y registrar o revertir partidas cuadradas en períodos abiertos. Los permisos se asignan por empresa. Al cambiar permisos o contraseña se invalidan las sesiones anteriores del usuario.

El selector de la barra superior permite cambiar de empresa. Cada **Nueva empresa** empieza con libros independientes dentro de PostgreSQL, un catálogo básico en USD y libros vacíos. Las demás carpetas de FoxPro quedan fuera de la aplicación.
