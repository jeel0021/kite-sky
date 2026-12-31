// All names, designs and numbers here are original to this game.
export type Pattern = 'plain' | 'split' | 'diamond' | 'stripes' | 'moon' | 'checks' | 'sun';
export const PATTERNS: Pattern[] = ['plain', 'split', 'diamond', 'stripes', 'moon', 'checks', 'sun'];
export type Sticker = '' | 'star' | 'heart' | 'lotus' | 'bird' | 'bolt' | 'eye';
export const STICKERS: Sticker[] = ['', 'star', 'heart', 'lotus', 'bird', 'bolt', 'eye'];
export type Design = { a: string; b: string; pattern: Pattern; text: string; sticker?: Sticker; photo?: string };

export type Kite = { id: string; name: string; price: number; speed: number; lift: number; spin: number; size: number; /** 1 is ordinary. Light kites float in weak wind, heavy ones need more of it. */ weight: number; design: Design };
const d = (a: string, b: string, pattern: Pattern): Design => ({ a, b, pattern, text: '' });
const k = (id: string, name: string, price: number, speed: number, lift: number, spin: number, size: number, weight: number, design: Design): Kite => ({ id, name, price, speed, lift, spin, size, weight, design });
export const KITES: Kite[] = [
  k('gulab', 'Gulab', 0, 1, 1, 2.6, 1, 1, d('#ff3d81', '#ffd23f', 'split')),
  k('neela', 'Neel Pari', 80, 0.95, 1.15, 2.3, 1.05, 1.05, d('#2166ff', '#ffffff', 'diamond')),
  k('mirchi', 'Mirchi', 140, 1.2, 0.95, 3.2, 0.9, 0.85, d('#e5251f', '#1fa84a', 'split')),
  k('kesar', 'Kesar', 200, 1.05, 1.1, 2.6, 1, 1, d('#ff8a00', '#ffffff', 'sun')),
  k('chand', 'Chand Tara', 280, 1.1, 1.05, 2.4, 1, 1, d('#14213d', '#ffe8a3', 'moon')),
  k('jalebi', 'Jalebi', 360, 1.15, 1.1, 3, 0.95, 0.92, d('#ffb703', '#d00000', 'stripes')),
  k('shatranj', 'Shatranj', 450, 1.1, 1.2, 2.2, 1.1, 1.15, d('#111111', '#f5f5f5', 'checks')),
  k('mor', 'Mor Pankh', 600, 1.2, 1.15, 2.5, 1.05, 1.08, d('#008c8c', '#7b2cbf', 'diamond')),
  k('toofan', 'Toofan', 800, 1.35, 1, 3.3, 0.92, 0.88, d('#7209b7', '#4cc9f0', 'stripes')),
  k('bijli', 'Bijli', 1100, 1.4, 1.1, 2.9, 0.95, 0.94, d('#ffee32', '#202020', 'split')),
  k('raja', 'Aasman Raja', 1600, 1.35, 1.25, 2.4, 1.15, 1.25, d('#9d0208', '#ffba08', 'sun')),
];

export type Manjha = { id: string; name: string; price: number; power: number; tough: number; color: string };
const m = (id: string, name: string, price: number, power: number, tough: number, color: string): Manjha => ({ id, name, price, power, tough, color });
export const MANJHAS: Manjha[] = [
  m('gulabi', 'Gulabi', 0, 1, 1, '#ff2f92'),
  m('saada', 'Saada', 100, 1.12, 1.02, '#ffffff'),
  m('hara', 'Hara Kaanch', 220, 1.22, 1.05, '#70ff9a'),
  m('dori', 'Mazboot Dori', 300, 1.05, 1.4, '#c9a36b'),
  m('kesari', 'Kesari Dhaar', 420, 1.38, 1.1, '#ffa63d'),
  m('neelam', 'Neelam', 560, 1.3, 1.35, '#6ea8ff'),
  m('lal', 'Lal Toofan', 760, 1.6, 1.1, '#ff4d4d'),
  m('chandi', 'Chandi', 1000, 1.55, 1.4, '#dfe7ef'),
  m('sona', 'Sona Taar', 1500, 1.8, 1.55, '#ffd700'),
];

export type Sky = 'dawn' | 'noon' | 'golden' | 'dusk' | 'night';
/** Which kind of town: decides wall colours, roof shapes, openings and the skyline behind it. */
export type Style = 'pol' | 'rajasthan' | 'mughal' | 'himal' | 'coast';
export type Terrace = { id: number; name: string; city: string; style: Style; sky: Sky; walls: string[]; wind: number; bots: number; skill: number; goal: number; loots: number };

const PINK = ['#d99a83', '#cf8a74', '#e0b59c', '#c98f6f', '#dcc3a6'], BLUE = ['#6f9cc4', '#8db3d3', '#5d86b3', '#d9d6c8', '#a9c1d2'];
const LIME = ['#d8c49c', '#cfa777', '#a9bfae', '#e3d9c3', '#c98d6b', '#9fb4bd'], SAND = ['#cfa878', '#c0935f', '#dcc198', '#b98458', '#e0cfae'];
const BRICK = ['#b98f74', '#a9765b', '#d3bfa2', '#c2ab8b', '#8f9f98'], SEA = ['#a8bfb8', '#dcd3bd', '#c7a98a', '#8fb0b8', '#d6b6a0'];
const places: [string, string, Style, Sky, string[]][] = [
  ['Peepal Chowk', 'Ahmedabad', 'pol', 'golden', LIME], ['Dariya Khancho', 'Khambhat', 'coast', 'noon', SEA], ['Zari Gali', 'Surat', 'coast', 'dawn', SEA],
  ['Haveli Gali', 'Jaipur', 'rajasthan', 'golden', PINK], ['Neel Basti', 'Jodhpur', 'rajasthan', 'noon', BLUE], ['Kapda Market', 'Vadodara', 'pol', 'dusk', LIME],
  ['Raat Bazaar', 'Rajkot', 'pol', 'night', LIME], ['Ghat Upar', 'Varanasi', 'mughal', 'dawn', SAND], ['Nawab Chhat', 'Lucknow', 'mughal', 'golden', SAND],
  ['Jheel Kinara', 'Udaipur', 'rajasthan', 'dusk', SAND], ['Nadi Para', 'Dhaka', 'mughal', 'noon', BRICK], ['Gumbad Gali', 'Lahore', 'mughal', 'golden', BRICK],
  ['Pahadi Tol', 'Kathmandu', 'himal', 'noon', BRICK], ['Charbagh Roof', 'Hyderabad', 'mughal', 'dusk', SAND], ['Kesar Mohalla', 'Amritsar', 'mughal', 'dawn', BRICK],
  ['Sheher Kot', 'Bikaner', 'rajasthan', 'night', PINK], ['Kumhar Tol', 'Bhaktapur', 'himal', 'golden', BRICK], ['Bandar Mahal', 'Khambhat', 'coast', 'dusk', SEA],
  ['Utsav Shikhar', 'Ahmedabad', 'pol', 'night', LIME],
];
export const TERRACES: Terrace[] = places.map(([name, city, style, sky, walls], i) => ({
  id: i, name, city, style, sky, walls,
  wind: Math.round((0.82 + i * 0.028) * 100) / 100,
  bots: Math.min(9, 5 + Math.floor(i / 4)), // every kite with a line can be fought
  skill: Math.min(1, 0.12 + i * 0.049),
  goal: 2 + Math.floor(i / 3),
  loots: 1 + Math.floor(i / 7),
}));

export const BOT_NAMES = ['Pappu', 'Meena Ben', 'Chintu', 'Farida', 'Bablu', 'Kavya', 'Imran', 'Dadaji', 'Rinku', 'Sweety', 'Harpreet', 'Jignesh'];
export const kiteById = (id: string) => KITES.find((x) => x.id === id) ?? KITES[0];
export const manjhaById = (id: string) => MANJHAS.find((x) => x.id === id) ?? MANJHAS[0];

const COLOR = /^#[0-9a-fA-F]{6}$/;
// Real names stay possible: that is why some short words are left to the players' reports.
const BLOCKED = /(fuck|fuk|shit|bitch|chutiy|chutia|bhosd|bosdi|madarc|behenc|bhenc|benchod|gandu|gaand|randi|lauda|harami|nigg|cunt|pussy|slut|whore|fagg|porno|hitler|चूत|चुत|भोसड|मादरच|बहनच|भेनच|गांड|गाँड|रंडी|लौड|लंड(?!न)|ચૂત|ચુત|ભોસડ|માદરચ|બહેનચ|ભેનચ|ગાંડુ|રંડી|લોડો)/;
const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
export const cleanText = (s: unknown, max = 12) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
  return BLOCKED.test(t.toLowerCase().replace(/[013457@$!]/g, (c) => LEET[c]).replace(/[^\p{L}\p{M}]/gu, '')) ? '' : t;
};
/** Accept a design from another player. Photos are never accepted, they stay on the owner's device. */
export const cleanDesign = (x: unknown, fallback: Design): Design => {
  const v = (x ?? {}) as Partial<Design>;
  return {
    a: COLOR.test(v.a ?? '') ? v.a! : fallback.a,
    b: COLOR.test(v.b ?? '') ? v.b! : fallback.b,
    pattern: PATTERNS.includes(v.pattern as Pattern) ? (v.pattern as Pattern) : fallback.pattern,
    text: cleanText(v.text, 8),
    ...(v.sticker && STICKERS.includes(v.sticker) ? { sticker: v.sticker } : {}),
  };
};

const plain = (d: Design) => !d.photo && !d.text && !d.sticker;
/** The photographed kite that goes with an unchanged design, if there is one. */
export const artOf = (d: Design) => (plain(d) ? KITES.find((k) => k.design.a === d.a && k.design.b === d.b && k.design.pattern === d.pattern)?.id : undefined);
