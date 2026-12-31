import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import Home from '../resources/js/pages/home';
import { CompareView, Glossary, GlossaryEntry, Electorate, Method } from '../resources/js/components/Views';
import { Profile } from '../resources/js/components/Profile';
import { DatasetContext } from '../resources/js/data';
import { BY_ID, DATASET, RAW } from './dataset';
const noop = () => {};
const render = (node: ReactNode) => renderToString(<DatasetContext value={DATASET}>{node}</DatasetContext>).length;
const out = {
  app: renderToString(<Home {...RAW} operator_key={false} />).length,
  compare: render(<CompareView aId="obama" bId="neoliberal" setA={noop} setB={noop} />),
  glossary: render(<Glossary onShow={noop} onOpen={noop} returnTo={null} />),
  glossaryEntry: render(<GlossaryEntry slug="marco-rubio" onBack={noop} onShow={noop} onCompare={noop} onOpen={noop} />),
  electorate: render(<Electorate onShow={noop} />),
  method: render(<Method />),
  profileTrump: render(<Profile e={BY_ID.get('trump')!} onSelect={noop} onCompare={noop} />),
};
console.log(out);
