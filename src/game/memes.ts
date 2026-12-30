// Every meme sound in the game, in one place.
//
// To add one: put the file in public/audio/memes/ (an .m4a, 0.5 to 2.5 seconds) and add one line to CLIPS below:
//   { on: 'cut', file: 'my-new-line', hi: 'caption in Hindi', en: 'Caption in Hinglish', gu: 'caption in Gujarati' },
// A line is used in every language it has a caption for. `rare: true` makes it a legendary one.
// Write its source and license in docs/audio-credits.md. The recording script is scripts/memes/lines.tsv.
import type { Lang } from './save';

export type Moment = 'cut' | 'streak' | 'lost' | 'loot' | 'stolen' | 'escape' | 'gust' | 'idle' | 'unlock' | 'top3' | 'street' | 'taunt';
export type MemeMode = 'off' | 'normal' | 'full';
export type Clip = { on: Moment; file: string; rare?: boolean } & Partial<Record<Lang, string>>;
export type Rule = {
  /** A higher number interrupts a lower one. An equal or lower one stays quiet while somebody is speaking. */
  priority: number;
  /** Seconds before the same moment may speak again. */
  cooldown: number;
  /** How often it speaks, 0 to 1, in Normal and in Full Masti. */
  chance: [normal: number, full: number];
  /** Effects from public/audio/fx/ that start at once. One group is picked each time; in a group, one after another. */
  sting?: string[][];
  /** Seconds the voice waits, so that the sting lands first. */
  wait?: number;
  /** The voice comes from a neighbour's roof, not from the friend beside you. */
  roof?: boolean;
  /** Neighbours dance for this many seconds, and the camera gets a small punch. */
  party?: number;
};

export const RULES: Record<Moment, Rule> = {
  top3: { priority: 9, cooldown: 60, chance: [1, 1], sting: [['baraat']], wait: 1.7, party: 5 },
  unlock: { priority: 8, cooldown: 0, chance: [1, 1], sting: [['fanfare']], wait: 1.1, party: 4 },
  streak: { priority: 7, cooldown: 0, chance: [1, 1], sting: [['roll']], wait: 0.25, party: 3 },
  cut: { priority: 6, cooldown: 0, chance: [1, 1], sting: [['dhol-1'], ['dhol-2']], wait: 0.09, party: 1.6 },
  lost: { priority: 6, cooldown: 0, chance: [1, 1], sting: [['trombone'], ['shehnai']], wait: 0.09 },
  taunt: { priority: 5, cooldown: 0, chance: [1, 1], roof: true },
  loot: { priority: 4, cooldown: 0, chance: [1, 1], sting: [['cash']], wait: 0.09 },
  stolen: { priority: 4, cooldown: 0, chance: [1, 1], sting: [['seeti']], wait: 0.09 },
  escape: { priority: 3, cooldown: 6, chance: [0.9, 1], sting: [['heart']], wait: 0.09 },
  gust: { priority: 2, cooldown: 25, chance: [0.6, 1], sting: [['whoosh']], wait: 0.09, roof: true },
  idle: { priority: 2, cooldown: 20, chance: [0.8, 1], sting: [['crickets'], ['cooker'], ['crickets', 'cooker']], wait: 0.6, roof: true },
  street: { priority: 1, cooldown: 14, chance: [0.35, 0.9], sting: [['clink'], ['horn'], ['rickshaw'], ['cooker'], []], wait: 0.5, roof: true },
};
/** Minor moments (priority below 4) also keep this many seconds away from any other voice. */
export const QUIET = 6;
/** One time in this many, a moment that has a legendary line uses it. */
export const RARE = 20;
/** The six buttons of the online soundboard, by their number in the message. The server checks the number and this pause. */
export const TAUNTS = 6, TAUNT_PAUSE = 5000;
/** Everything the stings use, and the drums of a long pench. */
export const EFFECTS = [...new Set([...Object.values(RULES).flatMap((r) => (r.sting ?? []).flat()), 'legend', 'na', 'ge'])];

export const CLIPS: Clip[] = [
  { on: 'cut', file: 'cut-1-hi', hi: 'जलवा है हमारा!', en: 'Jalwa hai hamara!' },
  { on: 'cut', file: 'cut-1-gu', gu: 'જલવો છે આપણો!' },
  { on: 'cut', file: 'cut-2-hi', hi: 'काई पो छे!', en: 'Kai po che!' },
  { on: 'cut', file: 'cut-2-gu', gu: 'કાઈ પો છે!' },
  { on: 'cut', file: 'cut-3-hi', hi: 'लपेट! लपेट!', en: 'Lapet! Lapet!' },
  { on: 'cut', file: 'cut-3-gu', gu: 'લપેટ! લપેટ!' },
  { on: 'cut', file: 'cut-4-hi', hi: 'डोर नहीं, तलवार है ये!' },
  { on: 'cut', file: 'cut-4-en', en: 'Yeh dor nahi, talwar hai!' },
  { on: 'cut', file: 'cut-4-gu', gu: 'આ દોરી નહીં, તલવાર છે!' },
  { on: 'cut', file: 'cut-5-hi', hi: 'गई भैंस, गई पतंग!' },
  { on: 'cut', file: 'cut-5-en', en: 'Bhains gayi, patang gayi!' },
  { on: 'cut', file: 'cut-5-gu', gu: 'ગઈ ભેંસ, ગઈ પતંગ!' },
  { on: 'cut', file: 'cut-6-hi', hi: 'छत पे रहना है तो पूछ के उड़ाना!', rare: true },
  { on: 'cut', file: 'cut-6-en', en: 'Is chhat pe permission leke udaana!', rare: true },
  { on: 'cut', file: 'cut-6-gu', gu: 'આ ધાબે પૂછીને જ ચગાવવાની!', rare: true },
  { on: 'streak', file: 'streak-1-hi', hi: 'अरे भाई, भाई, भाई!', en: 'Arre bhai, bhai, bhai!' },
  { on: 'streak', file: 'streak-1-gu', gu: 'અરે ભાઈ, ભાઈ, ભાઈ!' },
  { on: 'streak', file: 'streak-2-hi', hi: 'आज पूरा आसमान खाली होगा!' },
  { on: 'streak', file: 'streak-2-en', en: 'Aaj poora sky khaali hoga!' },
  { on: 'streak', file: 'streak-2-gu', gu: 'આજે આખું આકાશ ખાલી!' },
  { on: 'streak', file: 'streak-3-hi', hi: 'रुको मत! काटते जाओ!', en: 'Ruko mat! Kaat-te jao!' },
  { on: 'streak', file: 'streak-3-gu', gu: 'અટકશો નહીં! કાપતા જાઓ!' },
  { on: 'streak', file: 'streak-4-hi', hi: 'भैया, आप मशीन हो क्या?', en: 'Bhaiya, aap machine ho kya?' },
  { on: 'streak', file: 'streak-4-gu', gu: 'ભાઈ, તમે મશીન છો કે શું?' },
  { on: 'lost', file: 'lost-1-hi', hi: 'अरे यार!', en: 'Arre yaar!' },
  { on: 'lost', file: 'lost-1-gu', gu: 'અરે યાર!' },
  { on: 'lost', file: 'lost-2-hi', hi: 'खतम! टाटा! बाय बाय!', en: 'Khatam! Tata! Bye bye!' },
  { on: 'lost', file: 'lost-2-gu', gu: 'ખતમ! ટાટા! બાય બાય!' },
  { on: 'lost', file: 'lost-3-hi', hi: 'और लो सस्ता मांझा!', en: 'Aur lo sasta manjha!' },
  { on: 'lost', file: 'lost-3-gu', gu: 'લો, લઈ આવો સસ્તો માંજો!' },
  { on: 'lost', file: 'lost-4-hi', hi: 'पतंग गई, इज़्ज़त भी गई!', en: 'Patang gayi, izzat bhi gayi!' },
  { on: 'lost', file: 'lost-4-gu', gu: 'પતંગ ગઈ, આબરૂ પણ ગઈ!' },
  { on: 'lost', file: 'lost-5-hi', hi: 'कोई नहीं, हवा खराब थी!' },
  { on: 'lost', file: 'lost-5-en', en: 'Koi nahi, network slow tha!' },
  { on: 'lost', file: 'lost-5-gu', gu: 'કંઈ નહીં, પવન ખરાબ હતો!' },
  { on: 'lost', file: 'lost-6-hi', hi: 'एक मिनट का मौन, पतंग के लिए!', rare: true },
  { on: 'lost', file: 'lost-6-en', en: 'Patang ke liye, ek minute ka maun!', rare: true },
  { on: 'lost', file: 'lost-6-gu', gu: 'પતંગ માટે, એક મિનિટનું મૌન!', rare: true },
  { on: 'loot', file: 'loot-1-hi', hi: 'मुफ़्त का माल!', en: 'Muft ka maal!' },
  { on: 'loot', file: 'loot-1-gu', gu: 'મફતનો માલ!' },
  { on: 'loot', file: 'loot-2-hi', hi: 'मिल गई! मेरी है, मेरी!', en: 'Mil gayi! Meri hai, meri!' },
  { on: 'loot', file: 'loot-2-gu', gu: 'મળી ગઈ! મારી છે, મારી!' },
  { on: 'loot', file: 'loot-3-hi', hi: 'इसे कहते हैं बचत!' },
  { on: 'loot', file: 'loot-3-en', en: 'Isko bolte hain saving!' },
  { on: 'loot', file: 'loot-3-gu', gu: 'આને કહેવાય બચત!' },
  { on: 'loot', file: 'loot-4-hi', hi: 'एक के साथ एक फ्री!' },
  { on: 'loot', file: 'loot-4-en', en: 'Buy one, get one free!' },
  { on: 'loot', file: 'loot-4-gu', gu: 'એક સાથે એક ફ્રી!' },
  { on: 'loot', file: 'loot-5-hi', hi: 'बेटा, एक मेरे लिए भी लूट ला!', en: 'Beta, ek mere liye bhi loot la!', rare: true },
  { on: 'loot', file: 'loot-5-gu', gu: 'બેટા, એક મારા માટે પણ લૂંટી લાવ!', rare: true },
  { on: 'stolen', file: 'stolen-1-hi', hi: 'चोर! चोर!', en: 'Chor! Chor!' },
  { on: 'stolen', file: 'stolen-1-gu', gu: 'ચોર! ચોર!' },
  { on: 'stolen', file: 'stolen-2-hi', hi: 'ओए! वो मेरी थी!', en: 'Oye! Woh meri thi!' },
  { on: 'stolen', file: 'stolen-2-gu', gu: 'ઓય! એ મારી હતી!' },
  { on: 'stolen', file: 'stolen-3-hi', hi: 'मेहनत मेरी, माल तेरा?', en: 'Mehnat meri, maal tera?' },
  { on: 'stolen', file: 'stolen-3-gu', gu: 'મહેનત મારી, માલ તારો?' },
  { on: 'escape', file: 'escape-1-hi', hi: 'बच गया रे बाबा!', en: 'Bach gaya re baba!' },
  { on: 'escape', file: 'escape-1-gu', gu: 'બચી ગયો રે બાપા!' },
  { on: 'escape', file: 'escape-2-hi', hi: 'जान में जान आई!', en: 'Jaan mein jaan aayi!' },
  { on: 'escape', file: 'escape-2-gu', gu: 'જીવમાં જીવ આવ્યો!' },
  { on: 'escape', file: 'escape-3-hi', hi: 'बाल बाल बचे!', en: 'Baal baal bache!' },
  { on: 'escape', file: 'escape-3-gu', gu: 'માંડ માંડ બચ્યા!' },
  { on: 'escape', file: 'escape-4-hi', hi: 'डर गए थे ना?', en: 'Darr gaye the na?' },
  { on: 'escape', file: 'escape-4-gu', gu: 'બી ગયા હતા ને?' },
  { on: 'gust', file: 'gust-1-hi', hi: 'हवा आ गई!', en: 'Hawa aa gayi!' },
  { on: 'gust', file: 'gust-1-gu', gu: 'પવન આવ્યો!' },
  { on: 'gust', file: 'gust-2-hi', hi: 'टोपी संभालो!', en: 'Topi sambhalo!' },
  { on: 'gust', file: 'gust-2-gu', gu: 'ટોપી સાચવો!' },
  { on: 'gust', file: 'gust-3-hi', hi: 'अरे, मेरे पापड़ उड़ गए!', en: 'Arre, mere papad ud gaye!' },
  { on: 'gust', file: 'gust-3-gu', gu: 'અરે, મારા પાપડ ઊડી ગયા!' },
  { on: 'idle', file: 'idle-1-hi', hi: 'सो गया क्या?', en: 'So gaya kya?' },
  { on: 'idle', file: 'idle-1-gu', gu: 'સૂઈ ગયો કે શું?' },
  { on: 'idle', file: 'idle-2-hi', hi: 'पंखा चला दूं क्या?', en: 'Pankha chala doon kya?' },
  { on: 'idle', file: 'idle-2-gu', gu: 'પંખો ચાલુ કરું?' },
  { on: 'idle', file: 'idle-3-hi', hi: 'पतंग है या पोस्टर?', en: 'Patang hai ya poster?' },
  { on: 'idle', file: 'idle-3-gu', gu: 'પતંગ છે કે પોસ્ટર?' },
  { on: 'idle', file: 'idle-4-hi', hi: 'हवा भी छुट्टी पर है!' },
  { on: 'idle', file: 'idle-4-en', en: 'Hawa bhi leave pe hai!' },
  { on: 'idle', file: 'idle-4-gu', gu: 'પવન પણ રજા પર છે!' },
  { on: 'unlock', file: 'unlock-1-hi', hi: 'अपना टाइम शुरू!', en: 'Apna time shuru!' },
  { on: 'unlock', file: 'unlock-1-gu', gu: 'આપણો ટાઈમ શરૂ!' },
  { on: 'unlock', file: 'unlock-2-hi', hi: 'नई छत, नया जलवा!' },
  { on: 'unlock', file: 'unlock-2-en', en: 'Nayi chhat, naya swag!' },
  { on: 'unlock', file: 'unlock-2-gu', gu: 'નવું ધાબું, નવો જલવો!' },
  { on: 'unlock', file: 'unlock-3-hi', hi: 'सामान बांधो, छत बदलो!', en: 'Saamaan baandho, chhat badlo!' },
  { on: 'unlock', file: 'unlock-3-gu', gu: 'સામાન બાંધો, ધાબું બદલો!' },
  { on: 'top3', file: 'top3-1-hi', hi: 'बैंड बुलाओ! हम टॉप तीन में हैं!' },
  { on: 'top3', file: 'top3-1-en', en: 'Band bulao! Top three mein aa gaye!' },
  { on: 'top3', file: 'top3-1-gu', gu: 'બેન્ડ બોલાવો! ટોપ ત્રણમાં આવી ગયા!' },
  { on: 'top3', file: 'top3-2-hi', hi: 'पूरे मोहल्ले में जलेबी बांटो!', en: 'Poore mohalle mein jalebi baanto!' },
  { on: 'top3', file: 'top3-2-gu', gu: 'આખી પોળમાં જલેબી વહેંચો!' },
  { on: 'top3', file: 'top3-3-hi', hi: 'नाम याद रखना!', en: 'Naam yaad rakhna!' },
  { on: 'top3', file: 'top3-3-gu', gu: 'નામ યાદ રાખજો!' },
  { on: 'street', file: 'street-1-hi', hi: 'बेटा, नीचे आ जा!', en: 'Beta, neeche aa ja!' },
  { on: 'street', file: 'street-1-gu', gu: 'બેટા, નીચે આવી જા!' },
  { on: 'street', file: 'street-2-hi', hi: 'चाय! गरम चाय!', en: 'Chai! Garam chai!' },
  { on: 'street', file: 'street-2-gu', gu: 'ચા! ગરમ ચા!' },
  { on: 'street', file: 'street-3-hi', hi: 'अरे, छत पे चप्पल पहन के मत आना!' },
  { on: 'street', file: 'street-3-en', en: 'Arre, chappal utaar ke aana!' },
  { on: 'street', file: 'street-3-gu', gu: 'અરે, ચંપલ બહાર કાઢીને આવજો!' },
  { on: 'street', file: 'street-4-hi', hi: 'तिल के लड्डू तैयार हैं!' },
  { on: 'street', file: 'street-4-en', en: 'Til ke laddoo ready hain!' },
  { on: 'street', file: 'street-4-gu', gu: 'ઊંધિયું તૈયાર છે!' },
  { on: 'street', file: 'street-5-hi', hi: 'पापा, पकड़ो! पकड़ो!', en: 'Papa, pakdo! Pakdo!' },
  { on: 'street', file: 'street-5-gu', gu: 'પપ્પા, પકડો! પકડો!' },
  { on: 'taunt', file: 'taunt-1-hi', hi: 'आ जा मैदान में!', en: 'Aa ja maidaan mein!' },
  { on: 'taunt', file: 'taunt-1-gu', gu: 'આવી જા મેદાનમાં!' },
  { on: 'taunt', file: 'taunt-2-hi', hi: 'डर गया क्या?', en: 'Darr gaya kya?' },
  { on: 'taunt', file: 'taunt-2-gu', gu: 'બી ગયો કે શું?' },
  { on: 'taunt', file: 'taunt-3-hi', hi: 'बेटा, पहले ढील देना सीखो!', en: 'Beta, pehle dheel dena seekho!' },
  { on: 'taunt', file: 'taunt-3-gu', gu: 'બેટા, પહેલાં ઢીલ આપતાં શીખ!' },
  { on: 'taunt', file: 'taunt-4-hi', hi: 'वाह! क्या बात है!', en: 'Waah! Kya baat hai!' },
  { on: 'taunt', file: 'taunt-4-gu', gu: 'વાહ! શું વાત છે!' },
  { on: 'taunt', file: 'taunt-5-hi', hi: 'सॉरी भाई, गलती से कट गई!', en: 'Sorry bhai, galti se kat gayi!' },
  { on: 'taunt', file: 'taunt-5-gu', gu: 'સોરી ભાઈ, ભૂલથી કપાઈ ગઈ!' },
  { on: 'taunt', file: 'taunt-6-hi', hi: 'चलो, पहले चाय पी लो!', en: 'Chalo, pehle chai pee lo!' },
  { on: 'taunt', file: 'taunt-6-gu', gu: 'ચાલો, પહેલાં ચા પી લો!' },
];
/** The lines of one language, in order. Soundboard lines keep their button number. */
export const linesOf = (on: Moment, lang: Lang) => CLIPS.filter((c) => c.on === on && c[lang]);
