import Header from '@/components/Header';
import ProfileCard from '@/components/ProfileCard';
import Search from '@/components/Search';
import useRouteUsername from '@/hooks/useRouteUsername';
import cleanUsername from '@/utils/cleanUsername';
import { pageTitle } from '@/utils/pageTitle';
import type { ProfileResponse } from '@/utils/playerRequests';
import Head from 'next/head';
import { useState } from 'react';

export default function Home() {
  const username = useRouteUsername();
  const [attempt, setAttempt] = useState(0);
  if (username === null)
    return (
      <>
        <Head>
          <title>{pageTitle()}</title>
        </Head>
        <main className='flex-1' aria-busy='true' />
      </>
    );
  return (
    <Overview
      key={`${username}:${attempt}`}
      username={username}
      onRepeat={() => setAttempt(n => n + 1)}
    />
  );
}

function Overview({
  username,
  onRepeat
}: {
  username: string;
  onRepeat: () => void;
}) {
  const [profileError, setProfileError] = useState('');
  const [player, setPlayer] = useState<ProfileResponse>();

  const showDashboard = !!username && !profileError;
  // Discard speculative archive data if the profile resolves to a different player.
  const resolvedUsername = player
    ? cleanUsername(player.profile.username)
    : username;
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
            onRepeat={onRepeat}
            compact={showDashboard}
            isLoading={showDashboard && !player}
            error={profileError}
            setPlayer={setPlayer}
            setProfileError={setProfileError}
          />
        </div>

        {showDashboard && (
          <ProfileCard
            key={resolvedUsername}
            username={resolvedUsername}
            player={player}
          />
        )}
      </main>
    </>
  );
}
