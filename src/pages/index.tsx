import Header from '@/components/Header';
import ProfileCard from '@/components/ProfileCard';
import ProfileSkeleton from '@/components/ProfileSkeleton';
import Search from '@/components/Search';
import useRouteUsername from '@/hooks/useRouteUsername';
import { pageTitle } from '@/utils/pageTitle';
import type { ProfileResponse } from '@/utils/playerRequests';
import Head from 'next/head';
import { useState } from 'react';

export default function Home() {
  const username = useRouteUsername();
  if (username === null)
    return (
      <>
        <Head>
          <title>{pageTitle()}</title>
        </Head>
        <main className='flex-1' aria-busy='true' />
      </>
    );
  return <Overview key={username} username={username} />;
}

function Overview({ username }: { username: string }) {
  const [isLoading, setIsLoading] = useState(!!username);
  const [notFound, setNotFound] = useState(false);
  const [player, setPlayer] = useState<ProfileResponse>();

  const showDashboard = !!username && !notFound;
  const title = showDashboard
    ? pageTitle('Overview', player?.profile.username || username)
    : pageTitle();

  return (
    <>
      <Head>
        <title>{title}</title>
      </Head>
      <main
        className={
          showDashboard
            ? 'mx-auto w-full max-w-5xl flex-1 px-3 py-3 min-[360px]:px-4 sm:px-6 sm:py-8'
            : 'page-surface flex flex-1 flex-col items-center justify-center px-3 py-12.5'
        }
      >
        <div
          className={
            showDashboard
              ? 'mb-3 flex flex-wrap items-center justify-between gap-3 sm:mb-5'
              : 'relative isolate flex w-full flex-col items-center'
          }
        >
          {showDashboard ? (
            <h1 className='text-2xl font-bold tracking-tight max-sm:sr-only'>
              Player Overview
            </h1>
          ) : (
            <>
              <div
                aria-hidden='true'
                className='pointer-events-none absolute top-1/2 -z-10 h-[min(28rem,75vh)] w-full max-w-3xl -translate-y-1/2 bg-radial from-secondary/20 to-transparent to-70%'
              />
              <Header />
            </>
          )}
          <Search
            selectedUsername={username}
            compact={showDashboard}
            isLoading={isLoading}
            error={
              notFound && !isLoading && (
                <>
                  Couldn’t load this profile.{' '}
                  <span className='block min-[480px]:inline'>
                    Check the username and try again.
                  </span>
                </>
              )
            }
            setIsLoading={setIsLoading}
            setPlayer={setPlayer}
            setNotFound={setNotFound}
          />
        </div>

        {isLoading ? (
          <ProfileSkeleton />
        ) : (
          player && <ProfileCard key={player.profile.username} {...player} />
        )}
      </main>
    </>
  );
}
