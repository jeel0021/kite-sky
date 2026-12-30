import type { Lang } from './save';

const en = {
  tagline: 'Fly from your own rooftop. Cross lines. Cut kites.',
  online: 'Play online', festival: 'Festival ladder', free: 'Free flight', shop: 'Kites & manjha', design: 'Design your kite',
  board: 'Leaderboard', settings: 'Settings', back: 'Back', name: 'Your name', start: 'Fly', terrace: 'Choose a terrace',
  tug: 'KHENCH', dheel: 'DHEEL', coins: 'coins', buy: 'Buy', use: 'Use', using: 'In use', goal: 'Cut {n} kites', lives: 'Kites left',
  won: 'Terrace won!', lost: 'All your kites are gone', again: 'Play again', next: 'Next terrace', menu: 'Menu', score: 'Score',
  cut: '{a} cut {b}!', loot: '{a} looted a kite!', youCut: 'KAI PO CHE!', youLost: 'Your kite is cut', pench: 'PENCH! keep your line moving',
  connecting: 'Joining the terrace…', offline: 'Connection lost, joining again…', challenge: 'Challenge a friend', accept: 'Accept challenge',
  challengeFrom: '{a} scored {n}. Same terrace, same wind, 90 seconds. Can you beat it?', share: 'Share on WhatsApp', copy: 'Copy link', copied: 'Copied',
  rotate: 'Turn your phone sideways', full: 'Full screen', sound: 'Sound', music: 'Music', swap: 'Swap button sides', lang: 'Language',
  today: 'Today', week: 'This week', all: 'All time', everywhere: 'All terraces', empty: 'No scores yet. Cut a kite online to be first.',
  tempBoard: 'No database connected: scores reset when the server restarts.', photo: 'Photo (stays on this device)', text: 'Text on kite', remove: 'Remove photo',
  help: 'Your kite spins by itself. When its nose points where you want to go, tap KHENCH. Tap fast to dart. Hold DHEEL to let line out. Cross another line and keep yours moving to cut it.',
  keys: 'Keyboard: Space / W to tug · S or D to hold dheel · mouse wheel to reel',
};
export type Key = keyof typeof en;

const hi: Record<Key, string> = {
  tagline: 'अपनी छत से पतंग उड़ाओ। पेंच लड़ाओ। पतंग काटो।',
  online: 'ऑनलाइन खेलो', festival: 'त्योहार की सीढ़ी', free: 'खुली उड़ान', shop: 'पतंग और मांझा', design: 'अपनी पतंग बनाओ',
  board: 'लीडरबोर्ड', settings: 'सेटिंग', back: 'वापस', name: 'आपका नाम', start: 'उड़ाओ', terrace: 'छत चुनो',
  tug: 'खींच', dheel: 'ढील', coins: 'सिक्के', buy: 'खरीदो', use: 'चुनो', using: 'चुना हुआ', goal: '{n} पतंग काटो', lives: 'बची पतंगें',
  won: 'छत जीत ली!', lost: 'आपकी सारी पतंगें कट गईं', again: 'फिर खेलो', next: 'अगली छत', menu: 'मेन्यू', score: 'स्कोर',
  cut: '{a} ने {b} की पतंग काटी!', loot: '{a} ने पतंग लूटी!', youCut: 'वो काटा!', youLost: 'आपकी पतंग कट गई', pench: 'पेंच! डोर चलाते रहो',
  connecting: 'छत पर पहुँच रहे हैं…', offline: 'कनेक्शन टूटा, फिर जुड़ रहे हैं…', challenge: 'दोस्त को चुनौती दो', accept: 'चुनौती स्वीकार करो',
  challengeFrom: '{a} ने {n} अंक बनाए। वही छत, वही हवा, 90 सेकंड। हरा सकते हो?', share: 'WhatsApp पर भेजो', copy: 'लिंक कॉपी करो', copied: 'कॉपी हुआ',
  rotate: 'फ़ोन आड़ा करो', full: 'फ़ुल स्क्रीन', sound: 'आवाज़', music: 'संगीत', swap: 'बटन की जगह बदलो', lang: 'भाषा',
  today: 'आज', week: 'इस हफ़्ते', all: 'अब तक', everywhere: 'सभी छतें', empty: 'अभी कोई स्कोर नहीं। ऑनलाइन पतंग काटकर पहले बनो।',
  tempBoard: 'डेटाबेस नहीं जुड़ा: सर्वर दोबारा चालू होने पर स्कोर मिट जाएंगे।', photo: 'फ़ोटो (इसी फ़ोन में रहेगी)', text: 'पतंग पर लिखो', remove: 'फ़ोटो हटाओ',
  help: 'पतंग खुद घूमती है। जब नोक सही दिशा में हो, खींच दबाओ। तेज़ दबाने से पतंग झपटती है। डोर छोड़ने के लिए ढील दबाए रखो। दूसरी डोर से पेंच लड़ाओ और अपनी डोर चलाते रहो।',
  keys: 'कीबोर्ड: Space / W खींच · S या D ढील · माउस व्हील से डोर',
};

const gu: Record<Key, string> = {
  tagline: 'તમારા ધાબેથી પતંગ ચગાવો. પેચ લડાવો. પતંગ કાપો.',
  online: 'ઓનલાઇન રમો', festival: 'તહેવારની સીડી', free: 'ખુલ્લી ઉડાન', shop: 'પતંગ અને માંજો', design: 'તમારો પતંગ બનાવો',
  board: 'લીડરબોર્ડ', settings: 'સેટિંગ', back: 'પાછા', name: 'તમારું નામ', start: 'ચગાવો', terrace: 'ધાબું પસંદ કરો',
  tug: 'ખેંચ', dheel: 'ઢીલ', coins: 'સિક્કા', buy: 'ખરીદો', use: 'પસંદ કરો', using: 'પસંદ છે', goal: '{n} પતંગ કાપો', lives: 'બાકી પતંગ',
  won: 'ધાબું જીત્યા!', lost: 'તમારા બધા પતંગ કપાઈ ગયા', again: 'ફરી રમો', next: 'આગળનું ધાબું', menu: 'મેનુ', score: 'સ્કોર',
  cut: '{a} એ {b} નો પતંગ કાપ્યો!', loot: '{a} એ પતંગ લૂંટ્યો!', youCut: 'કાપ્યો છે!', youLost: 'તમારો પતંગ કપાયો', pench: 'પેચ! દોરી ચાલુ રાખો',
  connecting: 'ધાબે પહોંચી રહ્યા છીએ…', offline: 'કનેક્શન તૂટ્યું, ફરી જોડાઈએ છીએ…', challenge: 'મિત્રને પડકાર આપો', accept: 'પડકાર સ્વીકારો',
  challengeFrom: '{a} ના {n} પોઇન્ટ. એ જ ધાબું, એ જ પવન, 90 સેકન્ડ. હરાવી શકશો?', share: 'WhatsApp પર મોકલો', copy: 'લિંક કૉપિ કરો', copied: 'કૉપિ થઈ',
  rotate: 'ફોન આડો કરો', full: 'ફુલ સ્ક્રીન', sound: 'અવાજ', music: 'સંગીત', swap: 'બટનની બાજુ બદલો', lang: 'ભાષા',
  today: 'આજે', week: 'આ અઠવાડિયે', all: 'અત્યાર સુધી', everywhere: 'બધાં ધાબાં', empty: 'હજી કોઈ સ્કોર નથી. ઓનલાઇન પતંગ કાપીને પહેલા બનો.',
  tempBoard: 'ડેટાબેઝ જોડાયો નથી: સર્વર ફરી ચાલુ થતાં સ્કોર ભૂંસાઈ જશે.', photo: 'ફોટો (આ ફોનમાં જ રહેશે)', text: 'પતંગ પર લખાણ', remove: 'ફોટો કાઢો',
  help: 'પતંગ જાતે ફરે છે. અણી સાચી દિશામાં હોય ત્યારે ખેંચ દબાવો. ઝડપથી દબાવો તો પતંગ ઝપટે. દોરી છોડવા ઢીલ દબાવી રાખો. બીજી દોરી સાથે પેચ લડાવો અને તમારી દોરી ચાલુ રાખો.',
  keys: 'કીબોર્ડ: Space / W ખેંચ · S અથવા D ઢીલ · માઉસ વ્હીલથી દોરી',
};

const all: Record<Lang, Record<Key, string>> = { en, hi, gu };
export const translator = (lang: Lang) => (key: Key, vars: Record<string, string | number> = {}) =>
  (all[lang] ?? en)[key].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
