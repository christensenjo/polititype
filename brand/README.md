# Polititype logo

The mark is a stout column whose base trails off into a thought bubble of two squares. Civic institutions, examined as ideas. It is built entirely from rectangles on a 64-unit grid, so it stays crisp at every size and matches the system's zero radius.

## Files
- `mark.svg`, `mark-dark.svg`, `mark-currentcolor.svg`: the mark on a 64x64 square, centred.
- `lockup.svg`, `lockup-dark.svg`, `lockup-currentcolor.svg`: mark plus wordmark. The wordmark is outlined, so it needs no font.
- `wordmark.svg`: wordmark alone.
- `favicon.svg`: switches between graphite and steel with the browser's colour scheme. `favicon-32.png` is the fallback.
- `icon-512.png`, `icon-192.png`, `apple-touch-icon.png`: steel mark on a graphite tile.

## Rules
- Colours: graphite `#171b21` on light, steel `#e7eaee` on dark. The logo never takes a party colour or any data colour.
- Wordmark: lowercase "polititype", Mona Sans weight 620, width 115, tracking -0.025em (SIL OFL, licence in `MonaSans-OFL.txt`).
- Clear space: the height of the larger trail square on every side.
- Minimum size: mark 16 px, lockup 20 px tall.
- Don't: round the corners, add a gradient or shadow, recolour the trail squares, or set the wordmark in capitals.

## Rebuilding
`python -I brand/build-logo.py <MonaSans[wdth,wght].ttf> brand/` regenerates every file here from the rectangle list at the top of the script (needs fonttools and Pillow; the font is at github.com/google/fonts, ofl/monasans). Copy the favicon and icon files into `public/` afterwards.
