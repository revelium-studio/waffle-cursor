# waffle cursor

A speed-reactive cursor trail effect. The pointer paints energy into a low-resolution
grid buffer, the buffer decays every frame (leaving a fall-off "snake" tail), and each
grid cell is rendered through the active preset.

## Presets

- **ASCII Unicode** — classic glyph ramp (`·:∙+=≠*◊#%@`), density follows intensity
- **ASCII Waffle** — halftone squares with a weave/phase offset (the default)
- **ASCII Porthole** — stroked circles that fill up at high intensity
- **ASCII Lines** — horizontal scanline bars

## Controls (lil-gui)

| group   | parameter        | what it does                                      |
| ------- | ---------------- | ------------------------------------------------- |
| cursor  | radius           | brush footprint in px (default 60)                |
| cursor  | softness         | edge falloff of the brush                         |
| cursor  | friction         | follower lag — lower is a lazier snake            |
| cursor  | speed influence  | how much velocity swells the brush and energy     |
| trail   | length (decay)   | per-frame persistence — higher leaves longer tail |
| pattern | cell size        | grid resolution                                   |
| pattern | gamma            | intensity response curve                          |
| pattern | phase            | weave offset (waffle) / inner dot (porthole)      |
| pattern | idle texture     | faint resting pattern behind the trail            |
| colors  | ink / paper      | foreground and background                         |

## Run

It is a static site with no build step — serve the folder:

```bash
npx serve .
```

## Stack

Vanilla JS, Canvas 2D, [lil-gui](https://lil-gui.georgealways.com/) from CDN.
