import { useMemo } from 'react';
import App from '../components/App';
import { buildDataset, DatasetContext } from '../data';
import type { RawDataset } from '../data/types';

/** The whole app. The server sends the raw dataset; the browser parses it and runs the projections. */
/** `operator_key` says whether the site has its own AI key, so visitors skip key setup; the key never reaches the browser. */
/** `slugs` names each glossary entry's page, /glossary/{slug}, by entry id. */
export default function Home({ dimensions, entities, electorate, hidden_from_map, operator_key, slugs }: RawDataset & { operator_key: boolean; slugs: Record<string, string> }) {
  const dataset = useMemo(() => buildDataset({ dimensions, entities, electorate, hidden_from_map }, slugs), [dimensions, entities, electorate, hidden_from_map, slugs]);
  return (
    <DatasetContext value={dataset}>
      <App operatorKey={operator_key} />
    </DatasetContext>
  );
}
