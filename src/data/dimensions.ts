// The 28 axes of the ideology space. Every entity is scored on these, -2..+2,
// in this exact order. "+" always means the `pos` pole, "-" the `neg` pole.
// Scores are hand-assigned (see Method tab); "." = no defined stance.
export interface Dimension {
  key: string;
  label: string;
  group: 'Economy' | 'Society' | 'Security & world' | 'Power & identity' | 'Temperament';
  neg: string;
  pos: string;
}

export const DIMENSIONS: Dimension[] = [
  // ── Economy (0-4)
  { key: 'redist', label: 'Redistribution', group: 'Economy', neg: 'Low taxes, minimal transfers', pos: 'Tax the rich, redistribute' },
  { key: 'reg', label: 'Market regulation', group: 'Economy', neg: 'Deregulate, let markets work', pos: 'Regulate business heavily' },
  { key: 'owner', label: 'Public ownership', group: 'Economy', neg: 'Private property & enterprise', pos: 'Social/collective ownership of industry' },
  { key: 'welfare', label: 'Safety net', group: 'Economy', neg: 'Shrink entitlements', pos: 'Universal, expansive programs' },
  { key: 'labor', label: 'Organized labor', group: 'Economy', neg: 'Right-to-work, weaker unions', pos: 'Pro-union, worker power' },
  // ── Trade, immigration, social (5-9)
  { key: 'protect', label: 'Trade protectionism', group: 'Economy', neg: 'Free trade', pos: 'Tariffs, protect domestic industry' },
  { key: 'immig', label: 'Immigration restriction', group: 'Society', neg: 'Open, expansive immigration', pos: 'Restrict, deport, secure borders' },
  { key: 'lgbt', label: 'LGBTQ & gender progressivism', group: 'Society', neg: 'Traditional sex/gender norms', pos: 'Expansive LGBTQ & trans rights' },
  { key: 'abort', label: 'Abortion rights', group: 'Society', neg: 'Pro-life, restrict abortion', pos: 'Pro-choice, protect access' },
  { key: 'race', label: 'Race-conscious politics', group: 'Society', neg: 'Colorblind; reject systemic-racism frame', pos: 'Systemic racism frame, race-conscious remedies' },
  // ── Religion, guns, security (10-14)
  { key: 'relig', label: 'Religion in public life', group: 'Society', neg: 'Strict secularism', pos: 'Faith shapes law & culture' },
  { key: 'guns', label: 'Gun rights', group: 'Society', neg: 'Strict gun control', pos: 'Expansive 2nd Amendment rights' },
  { key: 'police', label: 'Law & order', group: 'Security & world', neg: 'Decarcerate, shrink policing', pos: 'Tough on crime, more policing' },
  { key: 'hawk', label: 'Military interventionism', group: 'Security & world', neg: 'Anti-war, restraint', pos: 'Hawkish, use force abroad' },
  { key: 'multi', label: 'Alliances & int’l institutions', group: 'Security & world', neg: 'Go it alone, quit NATO/UN', pos: 'NATO, UN, multilateral order' },
  // ── Power & identity (15-19)
  { key: 'nation', label: 'Nation-first identity', group: 'Power & identity', neg: 'Cosmopolitan, universalist', pos: 'Nationalist, nation above all' },
  { key: 'civlib', label: 'Civil liberties', group: 'Power & identity', neg: 'Security state, surveillance OK', pos: 'Limit state power over individuals' },
  { key: 'central', label: 'Federal centralization', group: 'Power & identity', neg: 'States’ rights, localism', pos: 'Strong central/federal government' },
  { key: 'popul', label: 'Anti-establishment', group: 'Power & identity', neg: 'Trusts existing elites & parties', pos: 'People vs. corrupt elites' },
  { key: 'climate', label: 'Climate action', group: 'Power & identity', neg: 'Skeptical, pro-fossil fuels', pos: 'Aggressive decarbonization' },
  // ── Temperament (20-25)
  { key: 'trad', label: 'Cultural traditionalism', group: 'Temperament', neg: 'Change norms, question tradition', pos: 'Preserve tradition, family, faith' },
  { key: 'radical', label: 'Radical change', group: 'Temperament', neg: 'Incremental, status quo', pos: 'Revolutionary / tear it down' },
  { key: 'demo', label: 'Liberal-democratic pluralism', group: 'Temperament', neg: 'Authoritarian, illiberal', pos: 'Elections, checks & balances, pluralism' },
  { key: 'corp', label: 'Corporate skepticism', group: 'Temperament', neg: 'Pro-business', pos: 'Hostile to big corporations' },
  { key: 'speech', label: 'Free-speech maximalism', group: 'Temperament', neg: 'Speech norms, moderation OK', pos: 'Anti-“cancel culture,” minimal limits' },
  { key: 'expert', label: 'Trust in experts', group: 'Temperament', neg: 'Distrust experts, media, science bodies', pos: 'Technocratic, trusts institutions' },
  // ── Nationhood (26)
  { key: 'ethno', label: 'Ethnic nationhood', group: 'Power & identity', neg: 'Civic/creedal: anyone can be American', pos: 'Nation defined by race, ethnicity or religion' },
  // ── Global power (27). Support for US/Western primacy in world affairs, not willingness to use force (hawk)
  // or support for alliances and institutions (multi): an isolationist can still want American primacy.
  { key: 'west', label: 'US/Western global power', group: 'Security & world', neg: 'Oppose US/Western dominance of world affairs', pos: 'Support US/Western global primacy' },
];

export const D = DIMENSIONS.length;

/** Two-to-three-word pole names, used to auto-label MDS axis ends. [neg, pos] */
export const SHORT_POLES: Record<string, [string, string]> = {
  redist: ['low taxes', 'redistribution'],
  reg: ['deregulation', 'regulation'],
  owner: ['private enterprise', 'public ownership'],
  welfare: ['lean safety net', 'big safety net'],
  labor: ['anti-union', 'pro-union'],
  protect: ['free trade', 'protectionism'],
  immig: ['open immigration', 'restrict immigration'],
  lgbt: ['traditional gender norms', 'LGBTQ rights'],
  abort: ['pro-life', 'pro-choice'],
  race: ['colorblind', 'race-conscious'],
  relig: ['secular', 'religious'],
  guns: ['gun control', 'gun rights'],
  police: ['decarceration', 'law & order'],
  hawk: ['military restraint', 'hawkish'],
  multi: ['go-it-alone', 'multilateral'],
  nation: ['cosmopolitan', 'nationalist'],
  civlib: ['security state', 'civil liberties'],
  central: ['localism', 'centralized power'],
  popul: ['pro-establishment', 'anti-establishment'],
  climate: ['pro-fossil fuel', 'climate action'],
  trad: ['cultural change', 'traditionalist'],
  radical: ['incremental', 'radical change'],
  demo: ['illiberal', 'pluralist'],
  corp: ['pro-business', 'anti-corporate'],
  speech: ['speech norms', 'free-speech absolutist'],
  expert: ['distrust experts', 'trust experts'],
  ethno: ['civic nationhood', 'ethnic nationhood'],
  west: ['against Western power', 'Western primacy'],
};
