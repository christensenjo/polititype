// Writes one HTML page per glyph style and theme into the folder given (default /tmp/glyph-options), each a grid of
// sample entries at card and detail sizes. Screenshot them to compare the styles:
//   npx esbuild scripts/glyph-options.tsx --bundle --platform=node --jsx=automatic | node - /tmp/glyph-options
// Run it from the repository root; it reads the app's CSS from resources/css.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { EntityVisual } from '../resources/js/components/EntityVisual';
import { DatasetContext } from '../resources/js/data';
import { FAMILY_LABEL, LAYER_LABEL } from '../resources/js/lib/colors';
import type { GlyphStyle } from '../resources/js/lib/glyph';
import { TERM_BY_ID } from '../resources/js/lib/vocab';
import { BY_ID, DATASET } from './dataset';

// Similar pairs sit side by side: social and democratic socialism, libertarian and anarcho-capitalist, two health
// plans, two right-leaning Pew groups. Two background terms show the borrowed fingerprints.
const IDS = ['socdem', 'demsoc', 'libertarian', 'ancap', 'neocon', 'fascist', 'hawk', 'woke',
  'm4a', 'publicoption', 'tariffs', 'pew-ool', 'pew-nar', 'pew-ffc', 'term-gang-of-eight', 'term-squad'];
const STYLES: GlyphStyle[] = ['petals', 'bloom', 'strip'];
const out = process.argv[2] ?? '/tmp/glyph-options';
mkdirSync(out, { recursive: true });

const css = ['tokens', 'app'].map((f) => readFileSync(`resources/css/${f}.css`, 'utf8')).join('\n').replace(/^@import.*$/gm, '');
STYLES.forEach((style, n) => {
  for (const theme of ['light', 'dark'] as const) {
    const cells = IDS.map((id) => {
      const e = BY_ID.get(id), t = TERM_BY_ID.get(id);
      const subject = e ?? t!;
      const kind = e ? `${LAYER_LABEL[e.layer]} · ${FAMILY_LABEL[e.family]}` : 'Background term';
      return (
        <div key={id} className="cell">
          <div className="sizes">
            <EntityVisual subject={subject} size="lg" glyph={style} />
            <EntityVisual subject={subject} size="md" glyph={style} />
            <EntityVisual subject={subject} size="sm" glyph={style} />
          </div>
          <b>{subject.label}</b>
          <span>{kind}</span>
        </div>
      );
    });
    const body = renderToStaticMarkup(
      <DatasetContext value={DATASET}>
        <main>
          <h1>Option {n + 1}: {style} <span>{theme}</span></h1>
          <div className="grid">{cells}</div>
        </main>
      </DatasetContext>,
    );
    writeFileSync(`${out}/option-${n + 1}-${theme}.html`, `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>${css}
main { padding: 20px 24px 24px; width: 1000px; }
h1 { font-size: 20px; margin: 0 0 16px; font-weight: 600; } h1 span { color: var(--muted); font-weight: 400; }
.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.cell { background: var(--panel); border: 1px solid var(--line); padding: 12px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.cell span { color: var(--muted); font-size: 11px; font-family: var(--font-mono); }
.sizes { display: flex; align-items: flex-end; gap: 12px; margin-bottom: 6px; }
</style></head><body>${body}</body></html>`);
  }
});
console.log(`wrote ${STYLES.length * 2} pages to ${out}`);
