# Exportación configurable por plantilla

## Modelo y decisiones

No se identifica «menú», «sticker» u otra categoría para decidir cómo exportar.
La categoría clasifica; `PHYSICAL`/`DIGITAL`/`BOTH` describe uso; las capacidades
determinan los archivos disponibles. Una pieza física también puede ofrecer
una imagen para compartir sin cambiar su modalidad.

| Concepto | Configuración |
|---|---|
| Imprimible | Habilitado o no; PDF mediante impresión del navegador actualmente |
| Composición | Único (una pieza en una página) y/o Repetible (llenar una hoja) |
| Tamaño terminado | Presets arbitrarios con nombre, ancho y alto en **mm** |
| Personalizado | Permiso explícito y límites mínimo/máximo por dimensión |
| Hoja de repetición | Otros presets en mm, margen y separación |
| Orientación | Conservar medidas, vertical, horizontal; opciones permitidas |
| Forma | Rectangular, cuadrada, circular o redondeada |
| Marcas de corte | No incluir, opcional o siempre |
| Requisitos de imprenta | Sangrado por lado, zona segura y resolución raster objetivo |
| Imagen | Tipos PNG/JPG/WebP permitidos y lienzos en **px**, personalizados opcionales |
| Historia/publicación | Dos permisos; dimensiones centrales por red, no por plantilla |

El primer valor permitido es el predeterminado. Un único valor fija la opción;
no hace falta mostrar controles de forma/orientación si no hay alternativas.
Circular y cuadrada exigen dimensiones iguales. «Conservar medidas» respeta
50×30 mm sin transformarlo implícitamente en 30×50 mm.

La grilla reserva margen, separación y, por pieza, espacio de sangrado/marcas.
Si no cabe ninguna pieza se rechaza; hay un límite de 1.000 copias por hoja para
proteger al navegador. Repetible es una hoja completa del mismo diseño, no una
colección de productos distintos ni una cantidad/paginación de producción.

### Ejemplos sin reglas por categoría

- Una plantilla puede permitir 30×30, 40×40 y 50×50 mm, personalizado, forma
  circular/cuadrada y repetición en A4/Carta. El usuario nunca elige tamaños
  terminados de papel si no están en sus presets.
- Otra puede permitir Carta (215,9×279,4 mm) y Tabloide (279,4×431,8 mm),
  vertical/horizontal, forma rectangular fija y únicamente composición única.
- La misma estructura sirve para tarjetas, carteles o formatos futuros.

## Persistencia y publicación

`DisenosPlantillasExportacionConfiguracion` tiene una fila por plantilla:
`id` UUIDv7 propio como primary key, `disenoPlantillaId` como FK `UNIQUE` 1:1,
`configuracion` JSONB validado, fechas de creación y actualización. Es el
borrador. Se guarda en la misma transacción que la plantilla.

`documentoVistaPrevia.configuration.exportConfiguration` congela lo publicado.
Crear un diseño copia el snapshot y el documento **publicados**, nunca lo
autoguardado después. El borrador, la publicación y el diseño son independientes.
Importar/exportar JSON y copiar plantillas conserva la configuración.

Las plantillas antiguas no reciben reglas inventadas durante la migración.
Se deben configurar y publicar. Para el diseño
`01a25776-e83f-7a29-b623-4855427b7dab`, abrir su exportación y pulsar
volver a entrar a la exportación después de publicar
su plantilla. La acción solo actualiza esas capacidades; no borra personalización,
contenido ni inventario. Su RPC respeta RLS de negocio y no es anónima.

La pantalla de exportación también consulta directamente la fila actual de
`DisenosPlantillasExportacionConfiguracion`. Esa fila tiene prioridad en la vista
de exportación sobre una copia antigua, incluso si la copia válida tenía todas
las salidas desactivadas. `withTemplateExportConfiguration` construye una vista
de lectura sin alterar el snapshot ni el contenido persistidos. Esa misma vista
se utiliza en tarjetas, formulario, validación, vista previa y descarga. La
actualización explícita del snapshot publicado sigue siendo una acción separada.

La configuración de una exportación concreta vive temporalmente en sessionStorage
para navegar entre configuración y preview; se vuelve a validar contra el
snapshot publicado. No es una configuración de negocio persistente ni un archivo
reproducible. La arquitectura existente de trabajos/versiones/archivos sigue
reservada para el renderer profesional.

## Lo que piden realmente las imprentas

1. **Tamaño terminado ≠ hoja de impresión.** Normalmente la imprenta hace la
   imposición. Un PDF con una pieza puede ser preferible a una hoja repetida.
   Para impresión doméstica o planchas específicas sí es útil la repetición.
2. **Sangrado ≠ margen blanco.** Es arte adicional *fuera* de la línea de corte.
   3 mm es habitual; algunos proveedores piden 2, 4 mm u otra cantidad. Debe
   configurarse según la imprenta. No estirar/deformar el diseño para inventarlo.
3. **Zona segura** es un margen interior para texto/logos. No debe reducir todo
   el arte al exportar ni sustituye una validación de elementos cercanos al corte.
4. **Marcas de corte** van fuera del acabado y fuera del sangrado. No son siempre
   obligatorias: Gelato, por ejemplo, pide no incluirlas.
5. **Contorno de troquel/plotter** es un trazado vectorial cerrado en una tinta
   plana con nombre/acabado definido por el proveedor. Un borde discontinuo
   impreso o un recorte CSS circular **no** lo sustituye. Kiss-cut y die-cut
   también describen cortes físicos distintos, no solo la forma del arte.
6. **Resolución**: 300 ppp a tamaño final es una referencia habitual para imágenes
   raster; los vectores no dependen de esa cifra. Ampliar una imagen pequeña a
   más píxeles no recupera detalle. El preflight debe revisar resolución efectiva.
7. **Color, fuentes y PDF** dependen del proveedor: perfil ICC/output intent,
   fuentes incrustadas/contorneadas, TrimBox/BleedBox y, cuando se solicita,
   PDF/X-4 o PDF/X-1a. No basta con cambiar la extensión del archivo.

### Fuentes consultadas

- [Adobe: preparación de archivos para imprenta](https://www.adobe.com/express/learn/blog/how-to-prepare-print-ready-files)
- [Adobe: configurar sangrado](https://www.adobe.com/learn/indesign/web/set-print-bleed)
- [Gelato: requisitos de PDF, sangrado y ausencia de marcas](https://support.gelato.com/en/articles/8996349-what-are-the-design-requirements-for-pdf-uploads)
- [StickerApp: trazados de corte y tinta plana](https://stickerapp.com/support/artwork-design/templates-guidelines/how-to-make-your-own-cutlines)
- [StickerApp: composición de hojas y separación](https://stickerapp.com/support/stickers/products/sticker-sheet/sticker-sheet-layout-requirements)

## Alcance del motor actual

- Preview e impresión comparten geometría y SVG seguro del JSON. El diseño se
  ajusta completo, manteniendo proporción; no hay remaquetación inteligente para
  cada lienzo social ni paginación de inventario. Puede quedar espacio libre.
- Usa identidad real del negocio y overrides del diseño, no marca dummy.
- Imágenes generan un archivo al tamaño configurado; un fallo no entrega una
  miniatura antigua ni marca éxito sin archivo. Los recursos raster deben ser
  accesibles con CORS. Las fuentes siguen dependiendo del navegador/proveedor:
  no se garantiza paridad tipográfica exacta con Konva.
- PDF abre el diálogo de impresión. Elegir tamaño correspondiente y escala 100 %,
  sin encabezados/pies. Cancelar no se declara «PDF descargado».
- **Sangrado > 0 bloquea la descarga de impresión** hasta implementar arte de
  sangrado y un renderer adecuado. Se permite configurar y previsualizar.
  No se certifica CMYK, PDF/X, cajas PDF, fuentes incrustadas o resolución real.
- Las formas recortan visualmente el arte; no generan una capa técnica de troquel.
- Colecciones, hojas de fabricante (pitch exacto), impresión dúplex, cantidades,
  imposición/paginación, preflight y worker de PDF profesional quedan pendientes.

## Verificación

```bash
npm run test:export
npm run test:editor
npm run test:designs
npm run test:basic
npm run build
npm run lint
```

`tests/templateExport.integration.sql` comprueba validación SQL, atomicidad,
publicación independiente, copia de documentos publicados, actualización explícita
y RLS en una base descartable, con rollback.

Con Vite activo, abrir `/tests/browser/designExport.html` ejecuta diez regresiones
de UI con React y el hook real de carga. Usa una respuesta local con la estructura
de Supabase y no inicia sesión ni toca registros remotos. Verifica que una
respuesta asíncrona válida muestre las tres tarjetas aun cuando el snapshot del
diseño esté vacío; comprueba Carta/Tabloide, imagen, redes, preview directo,
retorno al formulario, errores/reintentos y respuestas tardías de otro diseño.
