# Brain brand kit and design system

A private core with everything else gathered round it. The mark, the map and the colours all say the same thing.

## The mark
A white ring with eight uneven dots around it, on a coral tile. No text, no outline.

- `../Brain.icon` is the source (Icon Composer), light and dark.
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
| Accent: links, focus | `#c22a3d` | `#ff8d80` |
| Heat, oldest to newest | `#f39c94` `#ea6460` `#cf2f42` `#7d1024` | `#8a2636` `#d23f4e` `#f98a7d` `#ffd9d2` |
| Private | `#c9c2c3` | `#4a4244` |

Heat means one thing: how recently a file was touched. The newest always has the most contrast with the page, so the order flips in dark mode. Don't use it for decoration. Private passages are hollow, never filled.

## Type
Tree Sans, borrowed from Joshua Tree. Tree Sans Display bold for headings, set tight at -0.025em. Regular, medium and semibold for the rest. Sizes: 13, 15, 17, 22, 28, and up to 64 for the title. The licence is in `../public/fonts/OFL.txt`.

## Space and shape
Spacing is 4, 8, 12, 16, 24, 32, 48, 96. Small corners are 8, buttons are fully round. No shadows.

## The map
- One dot is one passage. Never scale a dot to mean something else.
- Dots sit on a sunflower spiral, so any number fills an even disc. The newest files sit in the middle.
- The private core goes in the centre and the biggest projects sit closest to it.
- The dots grow outward once, on load. Reduced motion skips it.
- Every project is also in the list below, so nothing depends on colour or a mouse.
