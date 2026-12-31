import type { Lang } from './save';

const en = {
  tagline: 'Fly from your own rooftop. Cross lines. Cut kites.',
  online: 'Play online', festival: 'Uttarayan Day', free: 'Free flight', shop: 'Kites & manjha', design: 'Design your kite',
  board: 'Leaderboard', settings: 'Settings', back: 'Back', name: 'Your name', start: 'Fly', terrace: 'Choose a terrace',
  tug: 'KHENCH', dheel: 'DHEEL', coins: 'coins', buy: 'Buy', use: 'Use', using: 'In use', goal: "Cut {n} \u00b7 loot {m}", lives: 'Kites left',
  won: 'Terrace won!', lost: 'All your kites are gone', again: 'Play again', next: 'Next terrace', menu: 'Menu', score: 'Score',
  cut: '{a} cut {b}!', loot: '{a} looted a kite!', youCut: 'KAI PO CHE!', youLost: 'Your kite is cut', pench: 'PENCH! keep your line moving',
  connecting: 'Joining the terrace…', offline: 'Connection lost, joining again…', challenge: 'Pench Challenge', accept: 'Accept challenge',
  challengeFrom: '{a} scored {n}. Same terrace, same wind, 90 seconds. Can you beat it?', share: 'Share on WhatsApp', copy: 'Copy link', copied: 'Copied',
  rotate: 'Turn your phone sideways', full: 'Full screen', addHome: 'For full screen: tap Share, then Add to Home Screen.', music: 'Music', swap: 'Swap button sides', lang: 'Language',
  today: 'Today', yourPlace: 'Your place: #{n} of {m}', week: 'This week', all: 'All time', everywhere: 'All terraces', empty: 'No scores yet. Cut a kite online to be first.',
  tempBoard: 'No database connected: scores reset when the server restarts.', photo: 'Photo (stays on this device)', text: 'Text on kite', remove: 'Remove photo',
  help: 'Your kite spins by itself. When its nose points where you want to go, tap KHENCH. Tap fast to dart. Hold DHEEL to let line out. Cross another line and keep yours moving to cut it.',
  keys: 'Keyboard: Space / W / S to tug (hold for a steady pull) · D to hold dheel · mouse wheel to reel',
  line: "Line", tension: "Tension", wind: "Wind", tutorial: "Learn in 30 seconds", tutTap: "Tap KHENCH (Space or left click). Each tap pulls the kite where its nose points.", tutDheel: "Hold DHEEL (D or right click). The line runs out and the wind lifts the kite.", tutSteer: "The kite turns by itself. Tap when the white arrow points UP, and climb.", tutCross: "A neighbour is coming! When the lines cross, keep tapping KHENCH. A still line gets cut.", tutLoot: "KAI PO CHE! Touch the falling kite with your line to loot it.", tutDone: "You are ready!", loading: "Setting up the terrace…", you: "You", penchWin: "You are ahead. Keep the line running!", penchLose: "You are behind. Pull faster, or give DHEEL!", penchStill: "Your line is still: KHENCH or DHEEL now!", lineOut: "No more line: KHENCH!", shortLine: "Line is short: hold DHEEL", looted: "You looted a kite! +1 kite", quality: "Picture quality", auto: "Automatic", low: "Low", medium: "Medium", high: "High", haptics: "Vibration", sticker: "Sticker", none: "None", localCoins: "No database connected: coins are kept only on this device.", bots: "{n} neighbours", players: "up to 10 players", full1: "Too many players right now", full2: "The game is busy, so there is no free place for you yet. Stay here and you will get in as soon as somebody leaves, or play alone now.", down1: "Online play is not answering", down2: "We keep trying. You can play alone meanwhile.", alone: "Play alone", crowd: "{n} of {m} places taken",
  calmWind: "Hardly any wind. Pull when the nose points up, or the kite sinks.", wildWind: "Wild wind! Give DHEEL to calm the kite, pull only when the nose points up.", windOwn: "Terrace wind", windCalm: "Almost none", windLight: "Light", windStrong: "Strong", windWild: "Too strong",
  sound: "Effects", voices: "Meme voices", memes: "Meme mode", meme_off: "Off", meme_normal: "Normal", meme_full: "Full Masti", guide: 'How to play', allSounds: "All sounds", soundboard: "Soundboard", muteWho: "Mute:", credits: "Meme voices: new performances made with Indic Parler-TTS by AI4Bharat (Apache 2.0). Music composed for this game. Some effects are CC0 recordings from Freesound. Full list: docs/audio-credits.md in the game’s repository.",
  nameTaken: '{a} is taken. You are {b}, or type another name.',
  more: 'More games', moreKhanak: 'Arrow puzzle and AI chat', moreBlock: 'Block puzzle', moreSlip: 'Penguin waterslide run',
};
export type Key = keyof typeof en;

const hi: Record<Key, string> = {
  tagline: 'अपनी छत से पतंग उड़ाओ। पेंच लड़ाओ। पतंग काटो।',
  online: 'ऑनलाइन खेलो', festival: 'उत्तरायण का दिन', free: 'खुली उड़ान', shop: 'पतंग और मांझा', design: 'अपनी पतंग बनाओ',
  board: 'लीडरबोर्ड', settings: 'सेटिंग', back: 'वापस', name: 'आपका नाम', start: 'उड़ाओ', terrace: 'छत चुनो',
  tug: 'खींच', dheel: 'ढील', coins: 'सिक्के', buy: 'खरीदो', use: 'चुनो', using: 'चुना हुआ', goal: "{n} काटो · {m} लूटो", lives: 'बची पतंगें',
  won: 'छत जीत ली!', lost: 'आपकी सारी पतंगें कट गईं', again: 'फिर खेलो', next: 'अगली छत', menu: 'मेन्यू', score: 'स्कोर',
  cut: '{a} ने {b} की पतंग काटी!', loot: '{a} ने पतंग लूटी!', youCut: 'वो काटा!', youLost: 'आपकी पतंग कट गई', pench: 'पेंच! डोर चलाते रहो',
  connecting: 'छत पर पहुँच रहे हैं…', offline: 'कनेक्शन टूटा, फिर जुड़ रहे हैं…', challenge: 'पेंच चैलेंज', accept: 'चुनौती स्वीकार करो',
  challengeFrom: '{a} ने {n} अंक बनाए। वही छत, वही हवा, 90 सेकंड। हरा सकते हो?', share: 'WhatsApp पर भेजो', copy: 'लिंक कॉपी करो', copied: 'कॉपी हुआ',
  rotate: 'फ़ोन आड़ा करो', full: 'फ़ुल स्क्रीन', addHome: 'फ़ुल स्क्रीन के लिए: Share दबाओ, फिर Add to Home Screen।', music: 'संगीत', swap: 'बटन की जगह बदलो', lang: 'भाषा',
  today: 'आज', yourPlace: 'आपका स्थान: #{n} / {m}', week: 'इस हफ़्ते', all: 'अब तक', everywhere: 'सभी छतें', empty: 'अभी कोई स्कोर नहीं। ऑनलाइन पतंग काटकर पहले बनो।',
  tempBoard: 'डेटाबेस नहीं जुड़ा: सर्वर दोबारा चालू होने पर स्कोर मिट जाएंगे।', photo: 'फ़ोटो (इसी फ़ोन में रहेगी)', text: 'पतंग पर लिखो', remove: 'फ़ोटो हटाओ',
  help: 'पतंग खुद घूमती है। जब नोक सही दिशा में हो, खींच दबाओ। तेज़ दबाने से पतंग झपटती है। डोर छोड़ने के लिए ढील दबाए रखो। दूसरी डोर से पेंच लड़ाओ और अपनी डोर चलाते रहो।',
  keys: 'कीबोर्ड: Space / W / S खींच · D ढील · माउस व्हील से डोर',
  line: "डोर", tension: "खिंचाव", wind: "हवा", tutorial: "30 सेकंड में सीखो", tutTap: "खींच दबाओ (Space या बायाँ क्लिक)। पतंग अपनी नोक की ओर जाएगी।", tutDheel: "ढील दबाए रखो (D या दायाँ क्लिक)। डोर छूटेगी और हवा पतंग को उठाएगी।", tutSteer: "पतंग खुद घूमती है। जब सफ़ेद तीर ऊपर हो तब खींचो और ऊपर जाओ।", tutCross: "पड़ोसी आ रहा है! डोर मिलते ही खींच दबाते रहो। रुकी हुई डोर कट जाती है।", tutLoot: "वो काटा! गिरती पतंग को अपनी डोर से छूकर लूट लो।", tutDone: "आप तैयार हो!", loading: "छत तैयार हो रही है…", you: "आप", penchWin: "आप आगे हो। डोर चलाते रहो!", penchLose: "आप पीछे हो। तेज़ खींचो या ढील दो!", penchStill: "डोर रुकी है: अभी खींच या ढील!", lineOut: "डोर ख़त्म: खींच!", shortLine: "डोर छोटी है: ढील दो", looted: "पतंग लूटी! +1 पतंग", quality: "तस्वीर की गुणवत्ता", auto: "अपने आप", low: "कम", medium: "मध्यम", high: "उच्च", haptics: "कंपन", sticker: "स्टिकर", none: "कोई नहीं", localCoins: "डेटाबेस नहीं जुड़ा: सिक्के सिर्फ़ इसी फ़ोन में रहेंगे।", bots: "{n} पड़ोसी", players: "10 खिलाड़ी तक", full1: "अभी बहुत ज़्यादा खिलाड़ी हैं", full2: "गेम में भीड़ है, इसलिए अभी आपके लिए जगह नहीं है। यहीं रुकें, किसी के जाते ही आप अंदर आ जाएँगे। या अभी अकेले खेलें।", down1: "ऑनलाइन गेम जवाब नहीं दे रहा", down2: "हम कोशिश कर रहे हैं। तब तक आप अकेले खेल सकते हैं।", alone: "अकेले खेलें", crowd: "{m} में से {n} जगह भरी हैं", 
  calmWind: "हवा बहुत कम है। नोक ऊपर हो तब खींचो, वरना पतंग बैठ जाएगी।", wildWind: "तेज़ हवा! ढील देकर पतंग सँभालो, नोक ऊपर हो तभी खींचो।", windOwn: "छत की हवा", windCalm: "ना के बराबर", windLight: "हल्की", windStrong: "तेज़", windWild: "बहुत तेज़",
  sound: "इफ़ेक्ट", voices: "मीम आवाज़ें", memes: "मीम मोड", meme_off: "बंद", meme_normal: "नॉर्मल", meme_full: "फुल मस्ती", guide: 'कैसे खेलें', allSounds: "सारी आवाज़ें", soundboard: "साउंडबोर्ड", muteWho: "चुप कराओ:", credits: "मीम आवाज़ें: AI4Bharat के Indic Parler-TTS (Apache 2.0) से बनी नई रिकॉर्डिंग। संगीत इसी गेम के लिए बना है। कुछ इफ़ेक्ट Freesound की CC0 रिकॉर्डिंग हैं। पूरी सूची: docs/audio-credits.md",
  nameTaken: '{a} नाम लिया जा चुका है। आप {b} हैं, या दूसरा नाम लिखो।',
  more: 'और गेम', moreKhanak: 'एरो पज़ल और AI चैट', moreBlock: 'ब्लॉक पज़ल', moreSlip: 'पेंगुइन की वॉटरस्लाइड दौड़',
};

const gu: Record<Key, string> = {
  tagline: 'તમારા ધાબેથી પતંગ ચગાવો. પેચ લડાવો. પતંગ કાપો.',
  online: 'ઓનલાઇન રમો', festival: 'ઉત્તરાયણનો દિવસ', free: 'ખુલ્લી ઉડાન', shop: 'પતંગ અને માંજો', design: 'તમારો પતંગ બનાવો',
  board: 'લીડરબોર્ડ', settings: 'સેટિંગ', back: 'પાછા', name: 'તમારું નામ', start: 'ચગાવો', terrace: 'ધાબું પસંદ કરો',
  tug: 'ખેંચ', dheel: 'ઢીલ', coins: 'સિક્કા', buy: 'ખરીદો', use: 'પસંદ કરો', using: 'પસંદ છે', goal: "{n} કાપો · {m} લૂંટો", lives: 'બાકી પતંગ',
  won: 'ધાબું જીત્યા!', lost: 'તમારા બધા પતંગ કપાઈ ગયા', again: 'ફરી રમો', next: 'આગળનું ધાબું', menu: 'મેનુ', score: 'સ્કોર',
  cut: '{a} એ {b} નો પતંગ કાપ્યો!', loot: '{a} એ પતંગ લૂંટ્યો!', youCut: 'કાપ્યો છે!', youLost: 'તમારો પતંગ કપાયો', pench: 'પેચ! દોરી ચાલુ રાખો',
  connecting: 'ધાબે પહોંચી રહ્યા છીએ…', offline: 'કનેક્શન તૂટ્યું, ફરી જોડાઈએ છીએ…', challenge: 'પેચ ચેલેન્જ', accept: 'પડકાર સ્વીકારો',
  challengeFrom: '{a} ના {n} પોઇન્ટ. એ જ ધાબું, એ જ પવન, 90 સેકન્ડ. હરાવી શકશો?', share: 'WhatsApp પર મોકલો', copy: 'લિંક કૉપિ કરો', copied: 'કૉપિ થઈ',
  rotate: 'ફોન આડો કરો', full: 'ફુલ સ્ક્રીન', addHome: 'ફુલ સ્ક્રીન માટે: Share દબાવો, પછી Add to Home Screen.', music: 'સંગીત', swap: 'બટનની બાજુ બદલો', lang: 'ભાષા',
  today: 'આજે', yourPlace: 'તમારું સ્થાન: #{n} / {m}', week: 'આ અઠવાડિયે', all: 'અત્યાર સુધી', everywhere: 'બધાં ધાબાં', empty: 'હજી કોઈ સ્કોર નથી. ઓનલાઇન પતંગ કાપીને પહેલા બનો.',
  tempBoard: 'ડેટાબેઝ જોડાયો નથી: સર્વર ફરી ચાલુ થતાં સ્કોર ભૂંસાઈ જશે.', photo: 'ફોટો (આ ફોનમાં જ રહેશે)', text: 'પતંગ પર લખાણ', remove: 'ફોટો કાઢો',
  help: 'પતંગ જાતે ફરે છે. અણી સાચી દિશામાં હોય ત્યારે ખેંચ દબાવો. ઝડપથી દબાવો તો પતંગ ઝપટે. દોરી છોડવા ઢીલ દબાવી રાખો. બીજી દોરી સાથે પેચ લડાવો અને તમારી દોરી ચાલુ રાખો.',
  keys: 'કીબોર્ડ: Space / W / S ખેંચ · D ઢીલ · માઉસ વ્હીલથી દોરી',
  line: "દોરી", tension: "ખેંચાણ", wind: "પવન", tutorial: "30 સેકન્ડમાં શીખો", tutTap: "ખેંચ દબાવો (Space અથવા ડાબું ક્લિક). પતંગ અણીની દિશામાં જશે.", tutDheel: "ઢીલ દબાવી રાખો (D અથવા જમણું ક્લિક). દોરી છૂટશે અને પવન પતંગને ઊંચકશે.", tutSteer: "પતંગ જાતે ફરે છે. સફેદ તીર ઉપર હોય ત્યારે ખેંચો અને ઉપર જાઓ.", tutCross: "પડોશી આવે છે! દોરી મળે એટલે ખેંચ દબાવતા રહો. સ્થિર દોરી કપાઈ જાય છે.", tutLoot: "કાપ્યો છે! પડતા પતંગને તમારી દોરીથી અડીને લૂંટી લો.", tutDone: "તમે તૈયાર છો!", loading: "ધાબું તૈયાર થાય છે…", you: "તમે", penchWin: "તમે આગળ છો. દોરી ચાલુ રાખો!", penchLose: "તમે પાછળ છો. ઝડપથી ખેંચો અથવા ઢીલ આપો!", penchStill: "દોરી અટકી છે: ખેંચ અથવા ઢીલ!", lineOut: "દોરી પૂરી: ખેંચ!", shortLine: "દોરી ટૂંકી છે: ઢીલ આપો", looted: "પતંગ લૂંટ્યો! +1 પતંગ", quality: "ચિત્રની ગુણવત્તા", auto: "આપમેળે", low: "ઓછી", medium: "મધ્યમ", high: "ઊંચી", haptics: "કંપન", sticker: "સ્ટિકર", none: "કોઈ નહીં", localCoins: "ડેટાબેઝ જોડાયો નથી: સિક્કા ફક્ત આ ફોનમાં રહેશે.", bots: "{n} પડોશી", players: "10 ખેલાડી સુધી", full1: "અત્યારે બહુ બધા ખેલાડી છે", full2: "ગેમમાં ભીડ છે, એટલે હમણાં તમારા માટે જગ્યા નથી. અહીં જ રહો, કોઈ જશે એટલે તરત તમે અંદર આવી જશો. અથવા અત્યારે એકલા રમો.", down1: "ઑનલાઇન ગેમ જવાબ નથી આપતી", down2: "અમે પ્રયત્ન કરીએ છીએ. ત્યાં સુધી તમે એકલા રમી શકો છો.", alone: "એકલા રમો", crowd: "{m} માંથી {n} જગ્યા ભરાઈ છે", 
  calmWind: "પવન બહુ ઓછો છે. અણી ઉપર હોય ત્યારે ખેંચો, નહીં તો પતંગ બેસી જશે.", wildWind: "ભારે પવન! ઢીલ આપીને પતંગ સાચવો, અણી ઉપર હોય ત્યારે જ ખેંચો.", windOwn: "ધાબાનો પવન", windCalm: "નહિવત્", windLight: "હળવો", windStrong: "ભારે", windWild: "અતિ ભારે",
  sound: "ઇફેક્ટ", voices: "મીમ અવાજો", memes: "મીમ મોડ", meme_off: "બંધ", meme_normal: "નોર્મલ", meme_full: "ફુલ મસ્તી", guide: 'કેવી રીતે રમવું', allSounds: "બધા અવાજો", soundboard: "સાઉન્ડબોર્ડ", muteWho: "ચૂપ કરો:", credits: "મીમ અવાજો: AI4Bharat ના Indic Parler-TTS (Apache 2.0) થી બનેલાં નવાં રેકોર્ડિંગ. સંગીત આ ગેમ માટે જ બનાવ્યું છે. કેટલીક ઇફેક્ટ Freesound ની CC0 રેકોર્ડિંગ છે. પૂરી યાદી: docs/audio-credits.md",
  nameTaken: '{a} નામ લેવાઈ ગયું છે. તમે {b} છો, અથવા બીજું નામ લખો.',
  more: 'વધુ ગેમ', moreKhanak: 'એરો પઝલ અને AI ચેટ', moreBlock: 'બ્લોક પઝલ', moreSlip: 'પેંગ્વિનની વોટરસ્લાઇડ દોડ',
};

const all: Record<Lang, Record<Key, string>> = { en, hi, gu };
export const translator = (lang: Lang) => (key: Key, vars: Record<string, string | number> = {}) =>
  (all[lang] ?? en)[key].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
