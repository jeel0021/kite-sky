import { Policy } from '@/ui/Policy';
import { NAME, meta } from '../site';

export const metadata = meta('/privacy', 'Kite Sky: privacy policy and rules', 'What Kite Sky keeps about you, how to delete it, and the rules for playing with others.');
export default function Page() {
  return (
    <main className="menu" lang="en"><article className="panel guide">
      <nav className="row"><a className="button" href="/">‹ {NAME}</a></nav>
      <h1>Privacy policy and rules</h1>
      <Policy />
    </article></main>
  );
}
