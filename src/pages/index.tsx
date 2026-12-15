import Header from '@/components/Header';
import ProfileCard from '@/components/ProfileCard';
import ProfileSkeleton from '@/components/ProfileSkeleton';
import Search from '@/components/Search';
import { Alert, AlertDescription } from '@/components/ui/alert';
import useRouteUsername from '@/hooks/useRouteUsername';
import type { Profile, StatsWithCalculated, WinStreaks } from '@/types';
import { pageTitle } from '@/utils/pageTitle';
import { CircleX } from 'lucide-react';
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
  const [winStreaks, setWinStreaks] = useState<WinStreaks | null>(null);
  const [profile, setProfile] = useState<Profile>();
  const [stats, setStats] = useState<StatsWithCalculated>();

  const showDashboard = !!username && !notFound;
  const title = showDashboard
    ? pageTitle('Overview', profile?.username || username)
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
            setIsLoading={setIsLoading}
            setProfile={setProfile}
            setStats={setStats}
            setNotFound={setNotFound}
            setWinStreaks={setWinStreaks}
          />
        </div>

        {isLoading ? (
          <ProfileSkeleton />
        ) : (
          profile &&
          stats && (
            <ProfileCard
              key={profile.username}
              profile={profile}
              stats={stats}
              winStreaks={winStreaks}
            />
          )
        )}

        {!isLoading && notFound && (
          <Alert className='flex w-full items-center justify-center gap-3 bg-primary text-primary-foreground shadow-lg sm:w-4/5 md:w-2/3 lg:w-1/2 xl:w-1/3'>
            <CircleX className='shrink-0' />
            <AlertDescription className='text-current min-[360px]:text-base'>
              No user found. Please try again. 🤞🏻
            </AlertDescription>
          </Alert>
        )}
      </main>
    </>
  );
}
