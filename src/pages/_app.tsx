import { Analytics } from '@vercel/analytics/react';
import Navigation from '@/components/layout/Navigation';
import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import Head from 'next/head';
import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

function CopyrightYears() {
  // Static HTML may have been built in a previous year.
  return useSyncExternalStore(
    subscribe,
    () => `2023–${new Date().getFullYear()}`,
    () => '2023'
  );
}

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <meta
          name='viewport'
          content='width=device-width, initial-scale=1'
        />
        <link
          rel='icon'
          href='/favicon.ico?v=knight'
        />
        <title>Chess Profile</title>
      </Head>
      <div className='flex min-h-screen flex-col pb-[env(safe-area-inset-bottom)] supports-[height:100dvh]:min-h-dvh'>
        <Navigation />
        <Component {...pageProps} />
        <footer className='text-muted-foreground px-3 py-3 text-center text-xs'>
          © <CopyrightYears /> · Developed by{' '}
          <a
            href='https://linkedin.com/in/rickydefazio'
            target='_blank'
            rel='noopener noreferrer'
            className='hover:text-primary focus-visible:outline-ring whitespace-nowrap underline underline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4'
          >
            <svg
              aria-hidden='true'
              viewBox='0 0 16 16'
              fill='currentColor'
              className='mr-1 inline-block size-3 align-[-0.125em]'
            >
              <path
                fillRule='evenodd'
                d='M1.5 0h13A1.5 1.5 0 0 1 16 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 0 14.5v-13A1.5 1.5 0 0 1 1.5 0ZM3.5 2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8ZM2.3 6h2.4v7.7H2.3zM6.2 6h2.3v1.05C9 6.25 9.85 5.8 11 5.8c2.35 0 2.8 1.55 2.8 3.6v4.3h-2.4V9.9c0-1 0-2.05-1.3-2.05S8.6 8.9 8.6 9.85v3.85H6.2z'
              />
            </svg>
            Ricky DeFazio
          </a>
        </footer>
      </div>
      <Analytics />
    </>
  );
}
