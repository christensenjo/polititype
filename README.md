# Polititype

An interactive map of American political vocabulary. 64 ideologies and descriptor terms are scored on 27 stance axes and projected to 2D/3D with UMAP, t-SNE, or classical MDS. Politicians, policies, and Pew's 2026 electorate typology can be overlaid on the same space.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npx esbuild scripts/check.ts --bundle --platform=node | node   # print nearest neighbors for sample entities
```

## Layout
- `src/data/dimensions.ts`: the 27 axes (−2..+2 poles)
- `src/data/ideologies.ts`, `people.ts`, `policies.ts`, `electorate.ts`: one scored line per entity.
  Each line has 27 scores; `.` means no stance and `*` marks a defining tenet.
- `src/lib/vectors.ts`: masked weighted distance, affinity, and defining-tenet matching
- `src/lib/embed.ts`: UMAP (umap-js), exact t-SNE, classical MDS, and anchored overlay placement
- `src/styles/tokens.css`: every color, font, size, radius and shadow. Rebrand by changing this one file
- `src/components/ui/`: the design system primitives (Button, Tabs, SegmentedControl, Checkbox, Select, SearchInput, Disclosure, Text, Badge, Card, Icon). Behavior and ARIA come from UI SDK; see `docs/system/README.md`; run `npm run check:ds` to check tokens, components and bans
- `src/components/`: D3/React map, profile panel, compare, glossary, electorate, and method pages

To add a term, append an object to the relevant data file. Construction validates it, so a malformed line throws an error.

## Credits
- Interactive behavior (focus, keyboard, selection, popups, ARIA) is built on [UI SDK](https://github.com/vercel-labs/ui) by Vercel (`@ui-sdk/react`, `@ui-sdk/core`), licensed Apache-2.0.
