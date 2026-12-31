// What the game keeps about a player, and the rules for playing with others. Change this page together with the code it describes:
// src/server/store.ts (what is kept, and for how long), src/server/names.ts, src/game/save.ts, src/app/api/wallet/route.ts.
import { NAME, meta } from '../site';

export const metadata = meta('/privacy', 'Kite Sky: privacy policy and rules', 'What Kite Sky keeps about you, how to delete it, and the rules for playing with others.');
const CONTACT = 'multicodegenius@gmail.com'; // the support address on our Google Play pages

const PARTS: [string, string, string[]][] = [
  ['In short', '', ['No login, no ads, no payments with real money, and no advertising or analytics trackers.', 'Coins are earned in the game. They cannot be bought, sold or exchanged for anything.', 'We never ask for your real name, phone number, email, location or contacts. Please do not use your real full name as your player name.']],
  ['What the server keeps', '', [
    'Your player name. Other players see it above your kite and on the leaderboard.',
    'A player number made from a random key in your browser. The number is how the server knows you when you come back. The key itself is sent to the server over an encrypted connection and is not stored there.',
    'Your coins, the kites, manjha and terraces you have unlocked, and your leaderboard points.',
    'While you play online: your kite, its colours, sticker and text, and your moves, so that others on the terrace see your kite. This is gone about a minute after the round.',
    'If you report a name: that name and your player number.',
  ]],
  ['What stays on your device', '', ['Your settings, your kite designs and the random key.', 'A photo you put on a kite. It is never sent to us or to other players.', 'A copy of the game files, so that the solo modes open without internet.']],
  ['Who else handles it', '', ['Vercel runs our website and a Redis database service keeps the data, both only for us. As with any website, the hosting company sees your IP address and browser type and can keep them in its logs for a short time.', 'If you share a challenge link, the link holds your player name, your score and your kite design. Whoever has the link can read them.', 'We do not sell your data or give it to anyone for advertising.']],
  ['How long', '', ['Daily scores: up to 2 days. Weekly scores: up to 8 days.', 'A name nobody uses for 90 days is free for another player. Reports are kept for up to 90 days after the last one.', 'A name taken away after reports stays blocked for one year. So does the kite text of that player number.', 'Coins, purchases, terraces and all-time points stay until you delete them.']],
  ['Delete your data', 'delete', ['Open the game, then Settings, then “Delete my data”. Your name, coins, purchases, terraces and scores are deleted at once, on the server and in that browser.', 'You removed the app? Open this website in Chrome on the same phone and do the same: the game’s data is in Chrome.', `You lost the phone or cleared the browser? Write to ${CONTACT} with your player name. Without the key we may not be able to be sure that a name is yours.`, 'What stays: a report you made, until it expires, and a block after reports, so that it cannot be avoided by deleting.']],
  ['Rules for playing with others', 'rules', ['Do not use a player name or kite text that insults, threatens or harasses anyone, is sexual, spreads hate, promotes violence or anything illegal, pretends to be somebody else, or gives away personal details.', 'Some words are blocked by the game itself.', 'To hide or report somebody while playing online, tap the sound button and choose the player. On the leaderboard, tap ⚑.', 'When several players report a name, it is taken away and cannot be used again for a year. That player’s kite text is switched off too.']],
  ['Children', '', ['The game shows other people’s player names. Parents should choose the player name together with a young child. A parent can ask us to delete a child’s data at the address below.']],
];

export default function Page() {
  return (
    <main className="menu" lang="en"><article className="panel guide">
      <nav className="row"><a className="button" href="/">‹ {NAME}</a></nav>
      <h1>Privacy policy and rules</h1>
      <p>This page is about the game {NAME}, on the web and in the Android app. Last changed: 31 December 2026.</p>
      {PARTS.map(([title, id, lines]) => <section key={title} id={id || undefined}><h2>{title}</h2><ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul></section>)}
      <section><h2>Questions</h2><p>Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p></section>
      <section lang="hi"><h2>हिन्दी में, थोड़े में</h2><p>कोई लॉगिन नहीं, कोई विज्ञापन नहीं। सर्वर पर सिर्फ़ आपका खिलाड़ी नाम, सिक्के, खोली हुई चीज़ें और स्कोर रहते हैं। पतंग पर लगाई फ़ोटो आपके फ़ोन से बाहर नहीं जाती। सब मिटाने के लिए: सेटिंग्स, फिर “मेरा डेटा मिटाओ”।</p></section>
      <section lang="gu"><h2>ગુજરાતીમાં, ટૂંકમાં</h2><p>કોઈ લોગિન નહીં, કોઈ જાહેરાત નહીં. સર્વર પર ફક્ત તમારું ખેલાડી નામ, સિક્કા, ખોલેલી વસ્તુઓ અને સ્કોર રહે છે. પતંગ પર મૂકેલો ફોટો તમારા ફોનની બહાર જતો નથી. બધું કાઢી નાખવા: સેટિંગ્સ, પછી “મારો ડેટા કાઢી નાખો”.</p></section>
    </article></main>
  );
}
