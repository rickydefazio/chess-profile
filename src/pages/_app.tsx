import { Analytics } from '@vercel/analytics/react';
import Navigation from '@/components/Navigation';
import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import Head from 'next/head';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <meta name='viewport' content='width=device-width, initial-scale=1' />
        <link rel='icon' href='/favicon.ico?v=knight' />
        <title>Chess Profile</title>
      </Head>
      <div className='flex min-h-screen flex-col pb-[env(safe-area-inset-bottom)] supports-[height:100dvh]:min-h-dvh'>
        <Navigation />
        <Component {...pageProps} />
      </div>
      <Analytics />
    </>
  );
}
