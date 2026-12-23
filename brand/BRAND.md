# Brain brand kit and design system

One memory with every project gathered round it.

## The mark
A white ring with eight uneven dots around it in the five project colours, on a near-black tile. No text, no outline.

- `../mac/Brain.icon` is the source (Icon Composer), light and dark.
- `../icon.svg` is the flat copy. `icon-1024.png` is the App Store size, no alpha. `mark.svg` is the glyph alone, in `currentColor`.
- Keep clear space as wide as the ring's stroke. Smallest size 16 px.

## Colour
`../public/tokens.css` is the only place these are set.

| Role | Light | Dark |
|---|---|---|
| Background | `#ffffff` | `#0e0c0c` |
| Card | `#f7f5f5` | `#1a1617` |
| Text | `#1c1718` | `#f6f0f0` |
| Quiet text | `#6d6466` | `#a89c9e` |
| Links, focus | `#1c1718` | `#f6f0f0` |
| Icon tile, top to bottom | `#2b2527` | `#0e0c0c` |
| Apps | `#257de0` | `#338ced` |
| Games | `#f47230` | `#e76624` |
| Tools | `#00b894` | `#00a888` |
| Science and AI | `#f2a600` | `#d28e05` |
| Writing | `#ee7fac` | `#e24d8b` |

The five kinds are for projects only, never for buttons or text. Colour is never the only sign: every cluster is named and the list is sorted by kind. Age is a fade of the same colour, four steps. The interface has no colour of its own: links are ink with an underline, so the projects are the only colour on the page.

## Type
Tree Sans, borrowed from Joshua Tree. Tree Sans Display bold for headings, set tight at -0.025em. Regular, medium and semibold for the rest. Sizes: 13, 15, 17, 22, 28, and up to 64 for the title. The licence is in `../public/fonts/OFL.txt`.

## Space and shape
Spacing is 4, 8, 12, 16, 24, 32, 48, 96. Small corners are 8, buttons are fully round. No shadows.

## The map
- One dot is one passage. Never scale a dot to mean something else.
- Dots sit on a sunflower spiral, so any number fills an even disc. The newest files sit in the middle.
- Each kind has its own corner. The biggest project goes nearest the middle of it.
- Lines show which projects the search ties together, and only while you point at one.
- The dots grow outward once, on load. Reduced motion skips it.
- Every project is also in the list below, so nothing depends on colour or a mouse.

## The footer
The same dots, turning slowly, dithered on a 4x4 Bayer grid at 3 px a cell with scanlines and one bright sweep. It runs only while on screen and holds still for Reduce Motion.
