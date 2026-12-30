// All names, designs and numbers here are original to this game.
export type Pattern = 'plain' | 'split' | 'diamond' | 'stripes' | 'moon' | 'checks' | 'sun';
export const PATTERNS: Pattern[] = ['plain', 'split', 'diamond', 'stripes', 'moon', 'checks', 'sun'];
export type Design = { a: string; b: string; pattern: Pattern; text: string; photo?: string };

export type Kite = { id: string; name: string; price: number; speed: number; lift: number; spin: number; size: number; design: Design };
const d = (a: string, b: string, pattern: Pattern): Design => ({ a, b, pattern, text: '' });
const k = (id: string, name: string, price: number, speed: number, lift: number, spin: number, size: number, design: Design): Kite => ({ id, name, price, speed, lift, spin, size, design });
export const KITES: Kite[] = [
  k('gulab', 'Gulab', 0, 1, 1, 2.6, 1, d('#ff3d81', '#ffd23f', 'split')),
  k('neela', 'Neel Pari', 80, 0.95, 1.15, 2.3, 1.05, d('#2166ff', '#ffffff', 'diamond')),
  k('mirchi', 'Mirchi', 140, 1.2, 0.95, 3.2, 0.9, d('#e5251f', '#1fa84a', 'split')),
  k('kesar', 'Kesar', 200, 1.05, 1.1, 2.6, 1, d('#ff8a00', '#ffffff', 'sun')),
  k('chand', 'Chand Tara', 280, 1.1, 1.05, 2.4, 1, d('#14213d', '#ffe8a3', 'moon')),
  k('jalebi', 'Jalebi', 360, 1.15, 1.1, 3, 0.95, d('#ffb703', '#d00000', 'stripes')),
  k('shatranj', 'Shatranj', 450, 1.1, 1.2, 2.2, 1.1, d('#111111', '#f5f5f5', 'checks')),
  k('mor', 'Mor Pankh', 600, 1.2, 1.15, 2.5, 1.05, d('#008c8c', '#7b2cbf', 'diamond')),
  k('toofan', 'Toofan', 800, 1.35, 1, 3.3, 0.92, d('#7209b7', '#4cc9f0', 'stripes')),
  k('bijli', 'Bijli', 1100, 1.4, 1.1, 2.9, 0.95, d('#ffee32', '#202020', 'split')),
  k('raja', 'Aasman Raja', 1600, 1.35, 1.25, 2.4, 1.15, d('#9d0208', '#ffba08', 'sun')),
];

export type Manjha = { id: string; name: string; price: number; power: number; tough: number; color: string };
const m = (id: string, name: string, price: number, power: number, tough: number, color: string): Manjha => ({ id, name, price, power, tough, color });
export const MANJHAS: Manjha[] = [
  m('saada', 'Saada', 0, 1, 1, '#ffffff'),
  m('gulabi', 'Gulabi', 100, 1.12, 1.02, '#ff77b7'),
  m('hara', 'Hara Kaanch', 220, 1.22, 1.05, '#70ff9a'),
  m('dori', 'Mazboot Dori', 300, 1.05, 1.4, '#c9a36b'),
  m('kesari', 'Kesari Dhaar', 420, 1.38, 1.1, '#ffa63d'),
  m('neelam', 'Neelam', 560, 1.3, 1.35, '#6ea8ff'),
  m('lal', 'Lal Toofan', 760, 1.6, 1.1, '#ff4d4d'),
  m('chandi', 'Chandi', 1000, 1.55, 1.4, '#dfe7ef'),
  m('sona', 'Sona Taar', 1500, 1.8, 1.55, '#ffd700'),
];

export type Sky = 'dawn' | 'day' | 'noon' | 'dusk' | 'night';
export type Terrace = { id: number; name: string; city: string; sky: Sky; walls: string[]; wind: number; bots: number; skill: number; goal: number; domes: boolean; water: boolean; hills: boolean };

const places: [string, string][] = [
  ['Peepal Chowk', 'Amdavad'], ['Haveli Gali', 'Jaipur'], ['Chai Kona', 'Surat'], ['Ghat Upar', 'Varanasi'], ['Neel Basti', 'Jodhpur'],
  ['Sagar Chawl', 'Mumbai'], ['Purani Havel', 'Delhi'], ['Nawab Chhat', 'Lucknow'], ['Charbagh Roof', 'Hyderabad'], ['Jheel Kinara', 'Udaipur'],
  ['Howrah Para', 'Kolkata'], ['Anarkali Terrace', 'Lahore'], ['Pahadi Tol', 'Kathmandu'], ['Kapda Market', 'Vadodara'], ['Kesar Mohalla', 'Amritsar'],
  ['Sheher Kot', 'Bikaner'], ['Raat Bazaar', 'Indore'], ['Dariya Mahal', 'Rajkot'], ['Utsav Shikhar', 'Amdavad'],
];
const palettes = [
  ['#f4a261', '#e9c46a', '#e76f51', '#f1faee', '#a8dadc'], ['#f7a9a8', '#e8998d', '#f4d6cc', '#d4a373', '#faedcd'],
  ['#8ecae6', '#bde0fe', '#5a9bd5', '#f1faee', '#468faf'], ['#d8c3a5', '#c9ada7', '#e8d5b7', '#a98467', '#f0ead2'],
];
const skies: Sky[] = ['day', 'dawn', 'noon', 'dusk', 'day', 'night'];
export const TERRACES: Terrace[] = places.map(([name, city], i) => ({
  id: i, name, city,
  sky: i === 18 ? 'night' : skies[i % skies.length],
  walls: city === 'Jaipur' ? palettes[1] : city === 'Jodhpur' ? palettes[2] : palettes[i % 4],
  wind: 0.85 + (i % 5) * 0.09,
  bots: Math.min(5, 2 + Math.floor(i / 6)),
  skill: Math.min(1, 0.15 + i * 0.047),
  goal: 2 + Math.floor(i / 4),
  domes: i % 3 === 1, water: i % 4 !== 3, hills: i % 5 === 2 || city === 'Kathmandu',
}));

export const BOT_NAMES = ['Pappu', 'Meena Ben', 'Chintu', 'Farida', 'Bablu', 'Kavya', 'Imran', 'Dadaji', 'Rinku', 'Sweety', 'Harpreet', 'Jignesh'];
export const kiteById = (id: string) => KITES.find((x) => x.id === id) ?? KITES[0];
export const manjhaById = (id: string) => MANJHAS.find((x) => x.id === id) ?? MANJHAS[0];

const COLOR = /^#[0-9a-fA-F]{6}$/;
const BLOCKED = /(fuck|shit|bitch|chutiy|bhosd|madarc|behenc|gandu|randi|nigg)/i;
export const cleanText = (s: unknown, max = 12) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
  return BLOCKED.test(t.replace(/[^a-z]/gi, '')) ? '' : t;
};
/** Accept a design from another player. Photos are never accepted, they stay on the owner's device. */
export const cleanDesign = (x: unknown, fallback: Design): Design => {
  const v = (x ?? {}) as Partial<Design>;
  return {
    a: COLOR.test(v.a ?? '') ? v.a! : fallback.a,
    b: COLOR.test(v.b ?? '') ? v.b! : fallback.b,
    pattern: PATTERNS.includes(v.pattern as Pattern) ? (v.pattern as Pattern) : fallback.pattern,
    text: cleanText(v.text, 8),
  };
};
