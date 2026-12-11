import { renderToString } from 'react-dom/server';
import App from '../src/App';
import { CompareView, Glossary, Electorate, Method } from '../src/components/Views';
import { Profile } from '../src/components/Profile';
import { BY_ID } from '../src/data';
const noop = () => {};
const out = {
  app: renderToString(<App />).length,
  compare: renderToString(<CompareView aId="obama" bId="neoliberal" setA={noop} setB={noop} />).length,
  glossary: renderToString(<Glossary onShow={noop} />).length,
  electorate: renderToString(<Electorate onShow={noop} />).length,
  method: renderToString(<Method />).length,
  profileTrump: renderToString(<Profile e={BY_ID.get('trump')!} onSelect={noop} onCompare={noop} />).length,
};
console.log(out);
