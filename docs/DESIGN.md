# Design System Guide

This document is the implementation guide for the provisional corporate visual identity in `DESIGN_SYSTEM.md`. Read it before creating or modifying UI.

## Direction

The interface should feel creative, editorial, contemporary, and commercial. Use clean composition, strong contrast, generous whitespace, simple geometry, rounded corners, and consistent alignment. Avoid gradients, heavy shadows, excessive decoration, color overload, and invented brand elements.

## Tailwind tokens

The tokens are declared in `src/index.css` using Tailwind CSS v4's `@theme` directive:

| Token | Hex | Use |
|---|---|---|
| `acid-green` | `#A3F52B` | Primary brand emphasis and highlights |
| `creative-purple` | `#9361E8` | Secondary accent and interactive focus |
| `ink` | `#111111` | Text, structure, and high contrast surfaces |
| `paper` | `#FFFFFF` | Main background and contrast |
| `neutral` | `#F5F5F3` | Secondary backgrounds |
| `border` | `#E5E5E5` | Lines and borders |
| `muted` | `#666666` | Supporting text on light surfaces |
| `purple-soft` | `#EDE3FF` | Soft purple accent surfaces |

Use semantic classes such as `bg-ink`, `text-muted`, `border-border`, and `bg-acid-green`; do not introduce arbitrary color values in components unless the identity is intentionally updated.

## Typography

- Use `font-display` (`Space Grotesk`) for headlines and display text. Available weights: 500, 600, 700.
- Use `font-body` (`Inter`) for body copy, labels, and supporting text. Available weights: 400, 500, 600.
- Keep headings left-aligned, use a clear hierarchy, and avoid extended all-caps text.
- Display headings use tight tracking and approximately `1.05` line height; body copy uses approximately `1.5` line height.

## Composition and accessibility

- Aim for the visual balance of approximately 65% white/neutral, 20% black, 10% green, and 5% purple.
- Use black text on green and purple surfaces, and white text on black surfaces.
- Do not use small green or purple text on white backgrounds.
- Maintain at least 4.5:1 contrast for normal text and 3:1 for large text.
- Never communicate meaning through color alone; pair color with text, shape, or an icon.
- Prefer simple monochromatic, stroke-based icons.

## Agent rules

1. Check this document before adding UI.
2. Reuse the existing Tailwind tokens and shared components.
3. Do not add gradients, unapproved colors, fonts, logos, or brand names.
4. Keep page-specific styling in the page folder and reusable styling in shared components.
5. If the design system changes, update both `DESIGN_SYSTEM.md` and this implementation guide.

## Internal AdminEditor workspace

`src/ui/pages/AdminEditor/AdminEditor.css` scopes the desktop editing workspace.
Its persistent white side panels use the existing field/border/typography tokens;
the artwork is separated from application controls with borders and shadows.
Acid green marks the primary publish action; creative purple marks selection.
Drafts autosave separately from publication. The canvas artwork may use arbitrary user-defined
colors and typefaces; those are document data, not application design tokens.
On narrow screens panels stack instead of reducing the canvas to an unusable
column. Other customer-facing pages retain the original light composition.

Image bindings in the authoring canvas use purple-soft placeholders with a
creative-purple outline and the literal metatag, even after preview uploads.
Preview artwork remains editable with the same purple selection controls.
Selecting a group/list in the layer tree makes the entire container the drag
target, including gestures starting over its text; select a child in the tree
to edit that child individually. Locked ancestors disable those interactions.
Artwork image tint uses the existing inspector fields and a native color picker;
fixed colors and brand-color bindings remain separate choices.

Template inventory maxima use the existing numeric inspector fields under
Configuration, labelled “vacío = sin límite”. Product and service maxima are
independent; preview data retains all entries and explains that only the first
N are drawn when a maximum is set.

## Mobile business artwork

In `/designs/:id/editor` and `/v/:code`, widths up to 640 px display artwork
with text 50% larger and logos 10% larger than the JSON's reference sizes.
Ordinary images and backgrounds keep their original size.
Apply the enlargement
before expanding lists so flow and automatic heights are recalculated. Preserve
the original canvas width, image crops, palette and document data; do not zoom
the whole sheet or introduce horizontal scrolling. Desktop, thumbnails, AdminEditor
and exports retain reference sizes. Print media uses the reference artwork.
After mobile scaling, inventory starts below the visible header artwork with a
24-reference-pixel gap; it must not overlap decorative images or the enlarged
logo. This is computed on a copy and does not move the stored layers.
Paginated decorative headers stay anchored to the page's top edge; body margins
do not inset them unless `headerInset` is explicitly enabled.

## BasicEditor mobile workspace

The account editor in `src/ui/pages/BasicEditor/` uses a full-height, scrollable
artwork area and a persistent white bottom toolbar, with safe-area padding.
Toolbar labels are Marca y color, Textos, Imágenes, optional Inventario, and Más.
Purple-soft marks the open tool; placeholder tools do not perform edits.
The back action and save status float over the artwork in compact paper surfaces.

Marca y color opens a white, bordered, rounded-top sheet of 50dvh immediately
above the toolbar. There is no backdrop and the artwork remains interactive.
The sheet scrolls independently and contains active business logo thumbnails,
palette swatches and the existing `react-colorful` picker. These colors are
artwork data, not additions to application tokens. The panel explicitly explains
that changes affect only this design. Más uses a smaller non-modal sheet.

## Export progress

Long exports reuse `LoadingBackdrop` with a readable stage/page label and an
optional **Cancelar exportación** button in the existing paper/ink tokens.
Cancellation stops the operation without success navigation or a partial download;
do not start a second export while cancellation is finishing.

Images/social exports retain the existing steps, cards and bottom action bar.
After **Preparar imágenes**, show a bordered paper section with file names,
individual download controls, and the primary **Guardar o compartir** action
when file sharing is supported. Otherwise offer one download per tap with a
counter. Keep prepared files after native cancellation. Explain that the web
cannot guarantee saving to Photos/Gallery; never label a share as gallery save.
