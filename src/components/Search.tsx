import { useEffect, useRef, useState } from 'react';
import type { Profile, StatsWithCalculated, IWinStreak } from '@/types';
import cleanUsername from '@/utils/cleanUsername';
import { useRouter } from 'next/router';

interface FetchResponse {
  profile: Profile;
  stats: StatsWithCalculated;
  winStreak: IWinStreak;
  timestamp: number;
}

interface SearchProps {
  isLoading: boolean;
  setProfile: React.Dispatch<React.SetStateAction<Profile | undefined>>;
  setStats: React.Dispatch<
    React.SetStateAction<StatsWithCalculated | undefined>
  >;
  setWinStreak: React.Dispatch<React.SetStateAction<IWinStreak>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setNotFound: React.Dispatch<React.SetStateAction<boolean>>;
}

const requestInit = {
  headers: {
    'x-api-key': process.env.NEXT_PUBLIC_API_KEY || ''
  }
};

export default function Search({
  isLoading,
  setProfile,
  setStats,
  setIsLoading,
  setNotFound,
  setWinStreak
}: SearchProps) {
  const router = useRouter();
  const queryUsername = router.query.username;
  const selectedUsername =
    typeof queryUsername === 'string' ? cleanUsername(queryUsername) : '';
  const [username, setUsername] = useState('');
  const [requestVersion, setRequestVersion] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUsername(e.target.value.trimStart().trimEnd());
  };

  useEffect(() => {
    if (!router.isReady) return;

    const controller = new AbortController();
    setProfile(undefined);
    setStats(undefined);
    setWinStreak({ current: 0, since: null });
    setNotFound(false);
    setUsername(selectedUsername);

    if (!selectedUsername) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const loadProfile = async () => {
      try {
        const response = await fetch(
          `/api/profile?${new URLSearchParams({ username: selectedUsername })}`,
          { ...requestInit, signal: controller.signal }
        );
        if (!response.ok) throw new Error('Error fetching data from the API');

        const data: FetchResponse = await response.json();
        if (controller.signal.aborted) return;

        setProfile(data.profile);
        setStats(data.stats);
        setWinStreak(data.winStreak);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setNotFound(true);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    void loadProfile();
    return () => controller.abort();
  }, [
    router.isReady,
    selectedUsername,
    requestVersion,
    setProfile,
    setStats,
    setWinStreak,
    setNotFound,
    setIsLoading
  ]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedUsername = cleanUsername(username);
    if (!cleanedUsername || isLoading || !router.isReady) return;

    if (cleanedUsername === selectedUsername) {
      setRequestVersion(version => version + 1);
      return;
    }

    await router.push(
      {
        pathname: router.pathname,
        query: { ...router.query, username: cleanedUsername }
      },
      undefined,
      { shallow: true, scroll: false }
    );
  };

  return (
    <form
      role='search'
      onSubmit={handleSubmit}
      className='mb-4 flex flex-col gap-2 text-white sm:flex-row'
    >
      <div className='form-control'>
        <div className='input-group'>
          <input
            type='search'
            id='searchInput'
            name='q'
            placeholder='Chess.com Username'
            className='input-bordered input rounded-r-none focus:outline-none'
            onChange={handleTextChange}
            value={username}
            autoComplete='off'
            autoCorrect='off'
            spellCheck={false}
            enterKeyHint='search'
            autoFocus
            ref={inputRef}
            aria-label='Search'
          />
          <button
            type='submit'
            disabled={isLoading || !username.trim() || !router.isReady}
            id='searchButton'
            aria-label='Search'
            className='btn-primary btn-square btn'
          >
            <svg
              xmlns='http://www.w3.org/2000/svg'
              className='h-6 w-6'
              fill='none'
              viewBox='0 0 24 24'
              stroke='currentColor'
            >
              <path
                strokeLinecap='round'
                strokeLinejoin='round'
                strokeWidth='2'
                d='M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z'
              />
            </svg>
          </button>
        </div>
      </div>
    </form>
  );
}
