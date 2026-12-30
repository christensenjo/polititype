import type { RawEntity, Family } from './types';

// Pew Research Center, "Beyond Red vs. Blue: The Political Typology" (June 10, 2026).
// Survey of 10,357 U.S. adults, Nov 17–30, 2025 (American Trends Panel); 9 clusters from 30 questions.
// Vectors are our translation of Pew's reported attitudes onto the 28 axes. The US/Western power axis uses
// Pew's item on how important it is for the U.S. to be the only military superpower (blank where Pew gives no reading).
// Column guide (5|5|5|5|6|2):
// redist reg owner welfare labor | protect immig lgbt abort race | relig guns police hawk multi |
// nation civlib central popul climate | trad radical demo corp speech expert | ethno west

const g = (id: string, label: string, family: Family, share: number, extra: string, v: string, summary: string): RawEntity =>
  ({ id, label, layer: 'group', family, share, extra, v, summary, confidence: 'medium' });

export const PEW_SOURCE = 'https://www.pewresearch.org/politics/2026/06/10/beyond-red-vs-blue-the-political-typology/';

export const GROUPS: RawEntity[] = [
  g('pew-nar', 'No Apologies Right', 'right', 9,
    '83% favor GOP, 1% Dem. 90% approve of Trump; 63% call him best president of last 40 yrs.',
    '-2 -1 -1 -2 -1 | 2 2 -2 -2 -2 | 1 2 2 0 -1 | 2 0 -1 2 -2 | 2 1 -1 0 2 -2 | 1 2',
    'Hard-line, unwaveringly pro-Trump conservatives. 81% back a national deportation effort, 73% say abortion should be illegal in all or most cases, and 70% are comfortable with open carry. Largely male, White, and Christian, and skews older.'),
  g('pew-ffc', 'Faith First Conservatives', 'right', 12,
    '82% favor GOP, 3% Dem. 81% approve of Trump.',
    '-1 -1 -1 -1 -1 | 1 2 -2 -2 -2 | 2 2 2 0 -1 | 2 0 -1 1 -2 | 2 0 0 0 1 -1 | 0.5 2',
    'Defined by religion and moral traditionalism. 82% say a Christian-based culture is extremely or very important, 83% say abortion should be illegal in all or most cases, and 98% say secure borders are very important. Majority Christian.'),
  g('pew-ur', 'Unconventional Right', 'center-right', 12,
    '65% favor GOP, 18% Dem. 53% approve of Trump (slipping).',
    '0 0 0 0 0 | 1 1 -1 0 -1 | 0 1 1 0 -1 | 1 0 0 1 -1 | 0 1 0 0 1 -1 | 0 1',
    'Younger, less engaged Republicans who are more moderate on abortion (43% illegal in most cases) and on the safety net. Most voted Trump in 2024, but he has lost ground with them.'),
  g('pew-ppr', 'Pragmatic and Polite Right', 'center-right', 11,
    '56% Rep/lean, 37% Dem/lean. Only 36% approve of Trump; voted Trump 54–40 in 2024.',
    '-1 -1 -1 -1 -1 | 0 0 0 0 0 | 0 1 1 1 1 | 0 0 -1 -1 0 | 0 -1 2 0 0 1 | -1 1',
    'The oldest group. Economically conservative, moderate on race and immigration (27% back mass deportation), and values civility. The pre-Trump GOP’s remaining base.'),
  g('pew-tom', 'Tuned-Out Middle', 'center', 9,
    '43% favor GOP, 49% Dem. Only 31% say which party wins Congress really matters.',
    '0 0 0 0 0 | 0 0 0 0 0 | 0 0 0 0 0 | 0 0 0 1 0 | 0 0 0 0 0 -1 | 0 .',
    'Politically divided, with exceptionally low interest in politics. Mixed or no views on most issues.'),
  g('pew-ool', 'Order and Opportunity Left', 'center-left', 18,
    '65% Dem/lean, 25% Rep/lean. The largest group.',
    '1 1 0 1 1 | 0 0 0 1 1 | 1 -1 1 0 1 | 0 0 1 0 1 | 0 0 1 1 0 0 | -1 1',
    'Economically liberal but worried about crime (53% call violent crime a very big problem) and supportive of border security (74%). One of the most racially diverse groups, with Hispanic and Black adults concentrated here. Socially more moderate.'),
  g('pew-lol', 'Left-Out Left', 'left', 12,
    '52% favor Dem, 10% GOP. 22% like democratic socialists.',
    '2 1 0 2 1 | 0 -1 1 1 2 | 0 -1 0 -1 0 | 0 0 1 2 1 | 0 1 0 2 0 -2 | -1 1',
    'Financially stressed, young and diverse, and feels ignored by politics. Deeply skeptical of institutions and the nation’s future. Democratic-leaning but not attached to the party.'),
  g('pew-ll', 'Loyal Liberals', 'center-left', 11,
    '77% favorable to Dem Party; 1% say Trump best president.',
    '1 1 -1 1 1 | -1 -1 2 2 2 | -1 -2 -1 0 2 | -1 1 1 -2 2 | -1 -1 2 1 -1 2 | -2 1',
    'Highly educated, largely White, very engaged. High trust in institutions and invested in US diplomatic leadership. Less far left on economics than Leftward Progressives. The Democratic establishment’s base.'),
  g('pew-lp', 'Leftward Progressives', 'far-left', 7,
    '61% favorable to Dem Party (skeptical); 66% like democratic socialists.',
    '2 2 1 2 2 | 0 -2 2 2 2 | -2 -2 -2 -2 0 | -2 1 1 1 2 | -2 2 2 2 -1 0 | -2 -1',
    'The youngest group, very progressive across the board. Critical of the economic system and of US military power, 0% favor deportation, and they back Democrats while doubting the party.'),
];

// Gallup annual ideology self-ID (U.S. adults). Only years the cited article reports.
// Jones, J.M. "New High of 45% in U.S. Identify as Political Independents." Gallup, Jan 12, 2026.
export const GALLUP_IDEOLOGY = [
  { year: 2025, conservative: 35, moderate: 33, liberal: 28 },
];
export const GALLUP_SOURCE = 'https://news.gallup.com/poll/700499/new-high-identify-political-independents.aspx';

// DSA national membership (DSA figures via InfluenceWatch & City & State)
export const DSA_MEMBERS = [
  { label: '2017', date: 2017.9, members: 32000 },
  { label: '2018', date: 2018.9, members: 55000 },
  { label: '2021 peak', date: 2021.5, members: 95000 },
  { label: 'Oct 2024', date: 2024.8, members: 50713 },
  { label: 'Dec 2025', date: 2025.95, members: 92912 },
];
export const DSA_SOURCE = 'https://www.cityandstateny.com/politics/2026/01/dsas-membership-nearly-doubled-start-mamdani-campaign/410966/';
