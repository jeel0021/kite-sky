'use client';
import dynamic from 'next/dynamic';

/** The first thing on screen, and what search engines read: plain text, there before any of the game has loaded. */
const First = () => (
  <main className="menu"><section className="home"><div className="hero">
    <h1>Kite<br />Sky</h1>
    <p>Fly from your own rooftop. Cross lines. Cut kites.</p>
    <p className="small">A free 3D Indian kite fighting game for Uttarayan. Play online with up to 10 players, right in your browser: pull with khench, let line out with dheel, win the pench and loot the falling kite. There is nothing to download or install.</p>
    <p className="small"><a href="/how-to-play">How to play</a> · <a href="/hi" lang="hi">हिन्दी</a> · <a href="/gu" lang="gu">ગુજરાતી</a> · <a href="/sounds">Sounds</a></p>
  </div></section></main>
);
const App = dynamic(() => import('./App'), { ssr: false, loading: First }); // the game needs the browser
export default function Start() { return <App />; }
