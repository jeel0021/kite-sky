import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="menu"><section className="home"><div className="hero">
      <h1>This kite<br />flew away</h1>
      <p>There is no page at this address.</p>
      <Link className="button primary" href="/">Play Kite Sky</Link>
    </div></section></main>
  );
}
