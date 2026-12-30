import { useMemo } from 'react';
import App from '../components/App';
import { buildDataset, DatasetContext } from '../data';
import type { RawDataset } from '../data/types';

/** The whole app. The server sends the raw dataset; the browser parses it and runs the projections. */
/** `ai_available` says whether live AI chat is configured; the key itself never reaches the browser. */
export default function Home({ dimensions, entities, electorate, ai_available }: RawDataset & { ai_available: boolean }) {
  const dataset = useMemo(() => buildDataset({ dimensions, entities, electorate }), [dimensions, entities, electorate]);
  return (
    <DatasetContext value={dataset}>
      <App aiAvailable={ai_available} />
    </DatasetContext>
  );
}
