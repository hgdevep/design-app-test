# Stickers y piezas planas

## Adaptación del documento técnico aportado

Se reutilizan `DisenosPlantillas`, `Disenos`, sus documentos declarativos y
`DisenosPlantillasExportacionConfiguracion`. La categoría existente **Etiquetas
y stickers** solo clasifica: ni su ID ni su slug activan el renderer. No hay
tablas de círculos, etiquetas, tamaños concretos o diseños individuales.

| Propuesta externa | Implementación en esta app |
| --- | --- |
| Nuevo esquema de capas HTML/JSON | `TemplateDocument`, bindings `brand.*`, inventario y QR vinculado existentes |
| Lienzo lógico de 1000 | El ejemplo JSON usa 1000; cada documento conserva sus unidades |
| Separar arte y medidas físicas | Documento para el arte; configuración genérica `print` para fabricación |
| Motor Node/Chromium nuevo | Exportador local jsPDF existente, SVG seguro y recursos congelados |
| Perfiles nuevos por imprenta | Parámetros existentes de `print`; sin catálogo paralelo ni certificación |
| Servicio/versionado nuevo | Borrador, publicación y copia independiente actuales; sin historial de exportaciones |
| QR con margen automático | Contrato actual sin margen/fondo automático; preflight reserva cuatro módulos |
| CMYK, PDF/X y CutContour | No implementados; no se simulan con líneas magenta |

Los moldes PDF aportados son **referencia técnica**, no assets que deban
imprimirse encima del negocio.

## Configuración

La capacidad opcional `print.flatArtwork` identifica piezas planas, reutilizable
también para tarjetas o etiquetas:

```json
{
  "cornerRadiusMm": 5,
  "finishes": ["KISS_CUT", "DIE_CUT"],
  "allowRotation90": true
}
```

Usa `SINGLE_PAGE` y `REPEATED_GRID`, orientación `ORIGINAL`, tamaños/forma,
sangrado/seguridad/ppp y papeles existentes. No mezcla hablador o paginación de
inventario en el mismo perfil de impresión. El radio afecta solo a `ROUNDED`
y se conserva en mm al cambiar de tamaño.

`DesignExportConfiguration.quantity` es opcional para pliegos planos: ausente
llena una hoja; presente produce la cantidad exacta, con última hoja incompleta.
Admite 1–10.000 piezas y hasta 100 hojas, sujeto a los límites existentes de
memoria/raster. `finish` debe estar permitido por la plantilla. No configura
fuerza, velocidad ni profundidad del equipo. Son selecciones temporales, no pedidos.

### Autoría

1. `/admin/editor` → **Importar / abrir** → abrir o pegar un JSON completo
   con `document` y `exportConfiguration` → **Crear desde JSON**.
   [`examples/sticker-circular.json`](examples/sticker-circular.json) es un archivo
   importable de referencia; no se importa en el código ni se añade al catálogo.
2. Elegir categoría/nombre y componer con las capas habituales. El ejemplo contiene
   logo y nombre; el QR se añade y vincula por los mecanismos existentes.
3. Declarar en `exportConfiguration.print` forma, medidas, sangrado, seguridad,
   papeles y `flatArtwork` (radio, acabados, rotación). También se puede editar
   el contrato completo en **Exportación → Configuración JSON**.
No hay selector de moldes, activador de stickers ni catálogo físico hardcodeado
   en el editor. Las guías y salidas se derivan exclusivamente de los datos.
4. El lienzo representa el corte. Guías: corte continuo, seguridad discontinua,
   sangrado exterior punteado. El overlay no pertenece al arte ni al PNG de autoría.
   La vista de producción del negocio muestra el sangrado real.
5. Publicar con las reglas existentes. No se crean plantillas remotas de ejemplo
   automáticamente. Los diseños nuevos reciben la copia publicada.

El ejemplo JSON declara círculo de 30, 40, 50, 60, 70, 80 y 100 mm,
predeterminado 50 mm. No son tamaños impuestos por el motor. Otra plantilla
puede declarar medidas distintas sin cambiar el código. Solo los tamaños
compatibles se agrupan en una plantilla: 40×20, 80×40 y 100×50 comparten proporción;
60×40 necesita otra composición. Publicación y exportación rechazan cambiar
la proporción del lienzo.

La plantilla puede declarar varias formas compatibles en `print.shapes`, por
ejemplo `["SQUARE", "CIRCLE", "ROUNDED"]` sobre un lienzo cuadrado. El negocio
elige **Forma** y **Tamaño terminado de la pieza** al entrar en **Imprimible**;
no hace esa selección el editor administrativo ni se infiere del nombre.
Los tamaños de `print.sizes` son del corte, no del papel; Carta/Tabloide/A4/A3
pertenecen a `print.sheet.sizes` y solo se usan al imponer un pliego.

### Diagnóstico de una salida A4 incorrecta

Un PDF de 210×297 mm para un arte cuadrado no demuestra que se haya activado
el flujo de piezas planas. Revisar el JSON real del borrador, la configuración
publicada y las copias de diseño: deben declarar `print.flatArtwork`, medidas
de corte compatibles y sangrado. Un perfil genérico A4 con `bleedMm: 0`
produce una página A4 sin las cajas de una pieza de 50 mm, aunque la plantilla
se llame “Stickers”. Corregir únicamente la configuración necesaria, sin
sobrescribir documentos, textos, logos ni datos publicados de los diseños.

## Archivo y preflight

- PDF individual predeterminado, con borde de corte: Ø50 → página 56×56 mm;
  MediaBox/CropBox/BleedBox 56×56 y TrimBox `[3,3,53,53]` mm.
  Las cajas rectangulares no describen por sí solas un corte circular.
- Pliegos del tamaño exacto del papel, cuadrícula centrada dentro del margen.
  Compara 0°/90° si se permite y gira arte y geometría juntos. No reduce ni añade
  piezas para completar la última hoja. Las cajas describen la hoja, no cada pieza.
- Nombre de archivo con forma, tamaño, sangrado, papel, cantidad y acabado.
- Fondo extendido sin ampliar el primer plano. Círculos/redondeados se enmascaran
  en el sangrado, no en el corte.
- Vistas del negocio con forma acabada y tipografía de referencia, sin aumento
  móvil de menús.
- Texto/logo/QR dentro de la forma segura real con transformaciones y fuentes
  cargadas. Variables de texto sin resolver y grupos que recortan contenido crítico
  bloquean la descarga.
- Antes del preflight, la salida centra y reduce uniformemente el contenido
  cuando invade la zona segura de la forma/medida elegida. Mide los glifos reales,
  logos y reserva del QR con las fuentes congeladas, sin estirar ni cambiar las
  posiciones relativas. Si ya cabe, conserva el diseño. El fondo mantiene su
  sangrado y el corte, pliego y documento guardado no cambian.
  La vista previa de exportación usa el mismo ajuste y fuentes que el PDF;
  las páginas siguen sin scripts y con el sandbox restringido.
  La reducción no elimina validaciones de QR pequeño, superposiciones,
  variables incompletas ni recortes internos de contenido crítico.
  Para logos con ajuste `contain`, se mide la envolvente convexa de los píxeles
  con alfa, no la caja del slot ni sus bandas vacías. Todos los píxeles con alfa
  cuentan, incluidos blancos opacos; no se borra tinta ni se modifica la imagen.
  La medición se limita a 4 megapíxeles por logo; por encima conserva el
  rectángulo de imagen como límite prudente, sin reservar el letterboxing.
  Ajuste y preflight comparten exactamente esos límites.
- QR autorizado/vectorial, escala uniforme y mínimo de módulo de 0,35 mm;
  reserva geométrica de cuatro módulos y tamaño total mínimo de 20 mm.
  Se rechaza invasión de esa reserva por otro texto/logo/QR crítico.
  No se oculta un QR silenciosamente por tamaño.
- Marcas exteriores solo si se permiten/solicitan; no equivalen a CutContour.
- Vista previa y PDF incluyen siempre el mismo borde de corte **negro
  discontinuo**, de 0,0882 mm y guiones/espacios de 1 mm como las guías del
  hablador. Se coloca sobre el tamaño terminado, no sobre el borde del
  sangrado, y no se reduce al adaptar el contenido.
  Ø30 → círculo de 30 mm a 3 mm del borde de la página de 36 mm.
  El trazo se conserva vectorial en el PDF, con curvas Bézier cerradas para
  círculos y esquinas redondeadas, también en copias giradas de un pliego.
  Es independiente de `cropMarks`, que solo controla las marcas exteriores.
  No hay PDF/card de corte separado ni descargas dobles: **Descargar** produce
  un archivo con arte y borde. Este borde se imprime; no es tinta plana
  `CutContour` ni un archivo automático específico de una cortadora/RIP.
- Mientras se prepara el ajuste, la vista previa muestra skeletons, sin el
  texto visible «Adaptando contenido».
- PDF híbrido RGB: arte raster a los ppp configurados, QR/marcas vectoriales.
  Las fuentes se congelan en el SVG rasterizado, no como texto PDF seleccionable.

**Límites:** no certifica PPI efectivo de imágenes originales, contraste/ausencia
de interferencias de todo el entorno del QR, fidelidad de color, PDF/X, CMYK,
tinta plana ni registro de máquina. El diseñador debe aportar suficiente
foto/patrón más allá del corte y mantener libre la reserva del QR; no se inventa
detalle raster. No incluye PNG físico a 300 ppp, troqueles libres ni archivos
de máquina específicos. Imagen/redes siguen siendo salidas digitales en px.

Imprimir al **100 %, sin ajustar a página** y validar tamaño, material, corte
y escaneo con la imprenta antes de producir.

## Migración y pruebas

Aplicar en orden `supabase/migrations/20261214220000_flat_artwork_print.sql`,
después de las migraciones existentes. Amplía la validación JSON conservando
constraints/permisos, sin modificar diseños, categorías, plantillas ni RLS.

Pruebas: `npm run test:stickers`, `test:table-tents`, `test:export`, `test:editor`,
`test:db`, `build` y `lint`. Con Vite, `/tests/browser/stickers.html` verifica UI
local, QR, seguridad circular, cajas/raster de PDF real a 300 ppp y cuatro hojas
Tabloide para 100 piezas; no guarda en Supabase ni descarga al disco.

Casos de los moldes: Carta Ø50 → 3×4=12; Tabloide Ø50 → 4×7=28;
A4 60×40 girado → 4×4=16; A3 40×40 → 5×8=40.
