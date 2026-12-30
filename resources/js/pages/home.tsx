import { useMemo } from 'react';
import App from '../components/App';
import { buildDataset, DatasetContext } from '../data';
import type { RawDataset } from '../data/types';

/** The whole app. The server sends the raw dataset; the browser parses it and runs the projections. */
export default function Home({ dimensions, entities, electorate }: RawDataset) {
  const dataset = useMemo(() => buildDataset({ dimensions, entities, electorate }), [dimensions, entities, electorate]);
  return (
    <DatasetContext value={dataset}>
      <App />
    </DatasetContext>
  );
}
