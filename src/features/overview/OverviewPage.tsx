import Header from '@/features/overview/components/Header';
import PlayerOverview from '@/features/overview/components/PlayerOverview';
import UsernameSearch from '@/components/UsernameSearch';
import usePlayerProfile from '@/hooks/usePlayerProfile';
import useRouteUsername from '@/hooks/useRouteUsername';
import normalizeUsername from '@/domain/username';
import { pageTitle } from '@/lib/pageTitle';
import Head from 'next/head';

export default function Home() {
  const username = useRouteUsername();

  if (username === null)
    return (
      <>
        <Head>
          <title>{pageTitle()}</title>
        </Head>
        <main
          className='flex-1'
          aria-busy='true'
        />
      </>
    );

  return (
    <Overview
      key={username}
      username={username}
    />
  );
}

function Overview({ username }: { username: string }) {
  const profile = usePlayerProfile(username);
  const player = profile.status === 'success' ? profile.player : undefined;
  const profileError = profile.status === 'error' ? profile.message : '';

  const showDashboard = !!username && profile.status !== 'error';
  // Discard speculative archive data if the profile resolves to a different player.
  const resolvedUsername = player
    ? normalizeUsername(player.profile.username)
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
                className='from-secondary/20 pointer-events-none absolute top-1/2 -z-10 h-[min(28rem,75vh)] w-full max-w-3xl -translate-y-1/2 bg-radial to-transparent to-70%'
              />
              <Header />
            </>
          )}
          <UsernameSearch
            selectedUsername={username}
            onRepeat={profile.retry}
            compact={showDashboard}
            isLoading={showDashboard && profile.status !== 'success'}
            error={profileError}
          />
        </div>

        {showDashboard && (
          <PlayerOverview
            key={`${resolvedUsername}:${profile.attempt}`}
            username={resolvedUsername}
            player={player}
          />
        )}
      </main>
    </>
  );
}
