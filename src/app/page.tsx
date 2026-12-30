'use client';
import dynamic from 'next/dynamic';

const App = dynamic(() => import('@/ui/App'), { ssr: false }); // the game needs the browser
export default function Page() { return <App />; }
