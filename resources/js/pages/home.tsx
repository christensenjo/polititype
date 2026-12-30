import { useMemo } from 'react';
import App from '../components/App';
import { buildDataset, DatasetContext } from '../data';
import type { RawDataset } from '../data/types';

/** The whole app. The server sends the raw dataset; the browser parses it and runs the projections. */
/** `operator_key` says whether the site has its own AI key, so visitors skip key setup; the key never reaches the browser. */
export default function Home({ dimensions, entities, electorate, operator_key }: RawDataset & { operator_key: boolean }) {
  const dataset = useMemo(() => buildDataset({ dimensions, entities, electorate }), [dimensions, entities, electorate]);
  return (
    <DatasetContext value={dataset}>
      <App operatorKey={operator_key} />
    </DatasetContext>
  );
}
