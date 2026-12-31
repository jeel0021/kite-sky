// The written guide, the same in three languages. Search engines read it, and so can a new player.
import { GUIDES, NAME, SITE, counts, ld } from './site';

const { terraces, kites, manjhas, cities } = counts;
type Text = { lang: 'en' | 'hi' | 'gu'; h1: string; intro: string; play: string; parts: [string, string[]][]; ask: string; faq: [string, string][]; cities: string; sounds: string };
export const TEXT: Record<Text['lang'], Text> = {
  en: {
    lang: 'en', h1: 'How to play Kite Sky, the online kite fighting game', play: 'Play now, free',
    intro: `${NAME} is a free 3D kite fighting game (patang baazi) that runs in your browser. You stand on an Indian rooftop on Uttarayan, fly a paper kite on glass-coated manjha, cross lines with your neighbours and cut their kites.`,
    parts: [
      ['Controls', ['Computer: left click, Space, W or S to pull (khench). Right click or D to let line out (dheel). The mouse wheel gives fine control.', 'Phone: turn it sideways. One big button pulls and the other lets line out. You can swap the sides in Settings.', 'Your kite turns slowly by itself. Pull when its nose points where you want to go, and tap quickly to make it dart.']],
      ['How to win a pench (kite fight)', ['Cross your line over another line. The two lines then saw at each other.', 'Keep your line moving: quick taps or a long dheel cut better than a line that stands still.', 'Stronger manjha cuts faster and lasts longer, but skill and timing decide most fights.', 'After a cut the loose kite drifts away on the wind. Touch it with your line to loot it.']],
      ['Game modes', ['Play Online: up to 10 players share one sky, and computer neighbours join quiet terraces.', `Uttarayan Day: ${terraces} terraces, each windier and harder than the last.`, 'Free Flight: practise alone in the wind you choose.', 'Pench Challenge: send a link on WhatsApp and a friend plays against your kite in the same wind.']],
      ['Kites, manjha and designs', [`Earn coins to unlock ${kites} kites and ${manjhas} kinds of manjha, each with its own speed, lift and cutting power.`, 'Design your own kite with colours, patterns, stickers and text.']],
    ],
    cities: 'Terraces', sounds: 'Hear every sound in the game', ask: 'Questions',
    faq: [
      ['Is Kite Sky free?', 'Yes. It is free to play and there is nothing to download or install.'],
      ['Can I play with friends?', 'Yes. Choose Play Online and pick the same terrace, or send a Pench Challenge link.'],
      ['Does it work on a phone?', 'It runs in modern browsers with WebGL 2, on phones, tablets and computers. On an iPhone, add it to the Home Screen to play full screen.'],
      ['What do khench and dheel mean?', 'Khench means pulling the line and dheel means letting it out. They are the two basic moves of Indian kite fighting.'],
      ['Which languages does the game have?', 'English with Hinglish shouts, Hindi and Gujarati.'],
    ],
  },
  hi: {
    lang: 'hi', h1: 'काइट स्काई कैसे खेलें: ऑनलाइन पतंगबाज़ी का 3D गेम', play: 'अभी मुफ़्त खेलें',
    intro: 'काइट स्काई (Kite Sky) एक मुफ़्त 3D पतंग गेम है जो सीधे ब्राउज़र में चलता है। उत्तरायण के दिन अपनी छत पर खड़े होकर पतंग उड़ाओ, पड़ोसियों से पेंच लड़ाओ और उनकी पतंग काटो।',
    parts: [
      ['कंट्रोल', ['कंप्यूटर: खींचने के लिए लेफ़्ट क्लिक, Space, W या S। ढील के लिए राइट क्लिक या D। माउस व्हील से बारीक कंट्रोल।', 'फ़ोन: फ़ोन आड़ा करो। एक बड़ा बटन खींच का है, दूसरा ढील का। सेटिंग्स में दोनों की जगह बदल सकते हो।', 'पतंग खुद धीरे घूमती है। जब नोक सही दिशा में हो तब खींचो, और तेज़ दबाओ तो पतंग झपटती है।']],
      ['पेंच कैसे जीतें', ['अपनी डोर दूसरी डोर के ऊपर से निकालो। दोनों डोरें एक-दूसरे को काटने लगती हैं।', 'डोर चलाते रहो: रुकी हुई डोर से तेज़ खींच या लंबी ढील बेहतर काटती है।', 'मज़बूत मांझा जल्दी काटता है और ज़्यादा टिकता है, पर जीत हुनर और टाइमिंग से होती है।', 'कटी पतंग हवा में बह जाती है। उसे अपनी डोर से छूकर लूट लो।']],
      ['गेम मोड', ['ऑनलाइन: एक आसमान में 10 खिलाड़ी तक, और खाली छतों पर कंप्यूटर पड़ोसी।', `उत्तरायण: ${terraces} छतें, हर छत पर हवा और मुक़ाबला पहले से तेज़।`, 'फ़्री फ़्लाइट: अपनी पसंद की हवा में अकेले अभ्यास।', 'पेंच चैलेंज: WhatsApp पर लिंक भेजो, दोस्त उसी हवा में तुम्हारी पतंग से लड़ेगा।']],
      ['पतंग, मांझा और डिज़ाइन', [`सिक्के कमाओ और ${kites} पतंगें और ${manjhas} तरह के मांझे खोलो।`, 'रंग, पैटर्न, स्टिकर और नाम से अपनी पतंग खुद बनाओ।']],
    ],
    cities: 'छतें', sounds: 'गेम की सारी आवाज़ें सुनो', ask: 'सवाल-जवाब',
    faq: [
      ['क्या काइट स्काई मुफ़्त है?', 'हाँ, गेम मुफ़्त है और कुछ डाउनलोड या इंस्टॉल नहीं करना पड़ता।'],
      ['क्या दोस्तों के साथ खेल सकते हैं?', 'हाँ। ऑनलाइन में एक ही छत चुनो, या पेंच चैलेंज का लिंक भेजो।'],
      ['क्या यह फ़ोन पर चलता है?', 'WebGL 2 वाले नए ब्राउज़र में फ़ोन, टैबलेट और कंप्यूटर पर चलता है। iPhone पर फ़ुल स्क्रीन के लिए इसे होम स्क्रीन पर जोड़ो।'],
    ],
  },
  gu: {
    lang: 'gu', h1: 'કાઇટ સ્કાય કેવી રીતે રમવું: ઓનલાઇન પતંગબાજીની 3D ગેમ', play: 'હમણાં મફત રમો',
    intro: 'કાઇટ સ્કાય (Kite Sky) એક મફત 3D પતંગ ગેમ છે જે સીધી બ્રાઉઝરમાં ચાલે છે. ઉત્તરાયણના દિવસે તમારા ધાબેથી પતંગ ચગાવો, પડોશીઓ સાથે પેચ લડાવો અને તેમની પતંગ કાપો.',
    parts: [
      ['કંટ્રોલ', ['કમ્પ્યુટર: ખેંચવા માટે લેફ્ટ ક્લિક, Space, W અથવા S. ઢીલ માટે રાઇટ ક્લિક અથવા D. માઉસ વ્હીલથી ઝીણો કંટ્રોલ.', 'ફોન: ફોન આડો કરો. એક મોટું બટન ખેંચનું છે, બીજું ઢીલનું. સેટિંગ્સમાં બંનેની બાજુ બદલી શકો છો.', 'પતંગ જાતે ધીમે ફરે છે. અણી સાચી દિશામાં હોય ત્યારે ખેંચો, અને ઝડપથી દબાવો તો પતંગ ઝપટે છે.']],
      ['પેચ કેવી રીતે જીતવો', ['તમારી દોરી બીજી દોરી ઉપરથી પસાર કરો. બંને દોરી એકબીજાને કાપવા લાગે છે.', 'દોરી ચાલુ રાખો: અટકેલી દોરી કરતાં ઝડપી ખેંચ કે લાંબી ઢીલ વધારે સારું કાપે છે.', 'મજબૂત માંજો જલદી કાપે છે અને વધારે ટકે છે, પણ જીત આવડત અને ટાઇમિંગથી મળે છે.', 'કપાયેલી પતંગ પવનમાં વહી જાય છે. તેને તમારી દોરીથી અડીને લૂંટી લો.']],
      ['ગેમ મોડ', ['ઓનલાઇન: એક આકાશમાં 10 ખેલાડી સુધી, અને ખાલી ધાબે કમ્પ્યુટર પડોશી.', `ઉત્તરાયણ: ${terraces} ધાબાં, દરેક ધાબે પવન અને મુકાબલો વધારે જોરદાર.`, 'ફ્રી ફ્લાઇટ: તમારી પસંદના પવનમાં એકલા પ્રેક્ટિસ.', 'પેચ ચેલેન્જ: WhatsApp પર લિંક મોકલો, મિત્ર એ જ પવનમાં તમારી પતંગ સામે લડશે.']],
      ['પતંગ, માંજો અને ડિઝાઇન', [`સિક્કા કમાઓ અને ${kites} પતંગ અને ${manjhas} જાતના માંજા ખોલો.`, 'રંગ, પેટર્ન, સ્ટિકર અને નામથી તમારી પોતાની પતંગ બનાવો.']],
    ],
    cities: 'ધાબાં', sounds: 'ગેમના બધા અવાજો સાંભળો', ask: 'સવાલ-જવાબ',
    faq: [
      ['શું કાઇટ સ્કાય મફત છે?', 'હા, ગેમ મફત છે અને કંઈ ડાઉનલોડ કે ઇન્સ્ટોલ કરવાનું નથી.'],
      ['શું મિત્રો સાથે રમી શકાય?', 'હા. ઓનલાઇનમાં એક જ ધાબું પસંદ કરો, અથવા પેચ ચેલેન્જની લિંક મોકલો.'],
      ['શું તે ફોન પર ચાલે છે?', 'WebGL 2 વાળા નવા બ્રાઉઝરમાં ફોન, ટેબ્લેટ અને કમ્પ્યુટર પર ચાલે છે. iPhone પર ફુલ સ્ક્રીન માટે તેને હોમ સ્ક્રીન પર ઉમેરો.'],
    ],
  },
};

export function Guide({ lang }: { lang: Text['lang'] }) {
  const t = TEXT[lang], url = SITE + GUIDES[lang];
  return (
    <main className="menu" lang={lang}><article className="panel guide">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld([
        { '@context': 'https://schema.org', '@type': 'FAQPage', url, inLanguage: lang, mainEntity: t.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: NAME, item: SITE }, { '@type': 'ListItem', position: 2, name: t.h1, item: url }] },
      ])} />
      <nav className="row"><a className="button" href="/">‹ {NAME}</a>{(Object.keys(GUIDES) as Text['lang'][]).filter((l) => l !== lang).map((l) => <a key={l} className="button" lang={l} hrefLang={l} href={GUIDES[l]}>{{ en: 'English', hi: 'हिन्दी', gu: 'ગુજરાતી' }[l]}</a>)}</nav>
      <h1>{t.h1}</h1>
      <p>{t.intro}</p>
      <a className="button primary" href="/">{t.play}</a>
      {t.parts.map(([title, lines]) => <section key={title}><h2>{title}</h2><ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul></section>)}
      <section><h2>{t.cities}</h2><p>{cities.join(', ')}</p></section>
      <section><h2>{t.ask}</h2>{t.faq.map(([q, a]) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}</section>
      <p><a href="/sounds">{t.sounds}</a> · <a href="/privacy">{{ en: 'Privacy and rules', hi: 'प्राइवेसी और नियम', gu: 'પ્રાઇવસી અને નિયમો' }[lang]}</a></p>
    </article></main>
  );
}
