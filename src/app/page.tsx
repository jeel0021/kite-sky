import Start from '@/ui/Start';
import { ABOUT, TITLE, gameData, ld, meta, siteData } from './site';

export const metadata = meta('/', TITLE, ABOUT);
export default function Page() { return <><script type="application/ld+json" dangerouslySetInnerHTML={ld([gameData, siteData])} /><Start /></>; }
