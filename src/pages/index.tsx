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
      <Header />
      <Search
        isLoading={isLoading}
        setIsLoading={setIsLoading}
        setProfile={setProfile}
        setStats={setStats}
        setNotFound={setNotFound}
        setWinStreaks={setWinStreaks}
      />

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
