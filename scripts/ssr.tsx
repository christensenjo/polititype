import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import Home from '../resources/js/pages/home';
import { CompareView, Electorate, Method } from '../resources/js/components/Views';
import { GlossaryEntry, GlossaryList } from '../resources/js/components/Glossary';
import { Profile } from '../resources/js/components/Profile';
import { DatasetContext } from '../resources/js/data';
import { BY_ID, DATASET, RAW } from './dataset';
const noop = () => {};
const render = (node: ReactNode) => renderToString(<DatasetContext value={DATASET}>{node}</DatasetContext>).length;
const out = {
  app: renderToString(<Home {...RAW} operator_key={false} slugs={{}} />).length,
  compare: render(<CompareView a={BY_ID.get('obama')!} b={BY_ID.get('neoliberal')!} stances={{}} setA={noop} setB={noop} onSwap={noop} onShow={noop} onShowResult={async () => {}} />),
  glossary: render(<GlossaryList onShow={noop} onOpen={noop} />),
  glossaryEntry: render(<GlossaryEntry id="rubio" onBack={noop} onOpen={noop} onShow={noop} onCompare={noop} />),
  electorate: render(<Electorate onShow={noop} />),
  method: render(<Method />),
  profileTrump: render(<Profile e={BY_ID.get('trump')!} onSelect={noop} onCompare={noop} onOpenCompare={noop} />),
};
console.log(out);
