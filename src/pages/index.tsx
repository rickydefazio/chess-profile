import Search from '@/components/Search';
import { useState } from 'react';
import type { Profile, StatsWithCalculated, WinStreaks } from '@/types';
import ProfileCard from '@/components/ProfileCard';
import Header from '@/components/Header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { CircleX } from 'lucide-react';

export default function Home() {
  const [isLoading, setIsLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [winStreaks, setWinStreaks] = useState<WinStreaks | null>(null);
  const [profile, setProfile] = useState<Profile>();
  const [stats, setStats] = useState<StatsWithCalculated>();

  return (
    <main className='page-surface flex flex-1 flex-col items-center justify-center px-3 py-[50px]'>
      <div className='relative isolate flex w-full flex-col items-center'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute top-1/2 -z-10 h-[min(28rem,75vh)] w-full max-w-3xl -translate-y-1/2 bg-radial from-secondary/20 to-transparent to-70%'
        />
        <Header />
        <Search
          isLoading={isLoading}
          setIsLoading={setIsLoading}
          setProfile={setProfile}
          setStats={setStats}
          setNotFound={setNotFound}
          setWinStreaks={setWinStreaks}
        />
      </div>

      {isLoading ? (
        <div
          role='status'
          className='flex flex-col items-center gap-1 text-info'
        >
          <Progress
            value={null}
            className='w-56'
            aria-label='Loading profile'
          />
          <span className='motion-safe:animate-pulse'>Loading...</span>
        </div>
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
  );
}
