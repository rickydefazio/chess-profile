import { useEffect, useRef, useState } from 'react';
import type { Profile, StatsWithCalculated, WinStreaks } from '@/types';
import cleanUsername from '@/utils/cleanUsername';
import { SearchIcon } from 'lucide-react';
import { InputGroup, InputGroupInput } from '@/components/ui/input-group';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/router';

interface FetchResponse {
  profile: Profile;
  stats: StatsWithCalculated;
  winStreaks: WinStreaks | null;
  timestamp: number;
}

interface SearchProps {
  compact: boolean;
  isLoading: boolean;
  setProfile: React.Dispatch<React.SetStateAction<Profile | undefined>>;
  setStats: React.Dispatch<
    React.SetStateAction<StatsWithCalculated | undefined>
  >;
  setWinStreaks: React.Dispatch<React.SetStateAction<WinStreaks | null>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setNotFound: React.Dispatch<React.SetStateAction<boolean>>;
}

const requestInit = {
  headers: {
    'x-api-key': process.env.NEXT_PUBLIC_API_KEY || ''
  }
};

export default function Search(props: SearchProps) {
  const { username } = useRouter().query;
  const selectedUsername =
    typeof username === 'string' ? cleanUsername(username) : '';

  return (
    <ProfileSearch
      key={selectedUsername}
      selectedUsername={selectedUsername}
      {...props}
    />
  );
}

function ProfileSearch({
  selectedUsername,
  compact,
  isLoading,
  setProfile,
  setStats,
  setIsLoading,
  setNotFound,
  setWinStreaks
}: SearchProps & { selectedUsername: string }) {
  const router = useRouter();
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!router.isReady) return;

    const controller = new AbortController();
    setProfile(undefined);
    setStats(undefined);
    setWinStreaks(null);
    setNotFound(false);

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
        setWinStreaks(data.winStreaks);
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
    setWinStreaks,
    setNotFound,
    setIsLoading
  ]);

  return (
    <UsernameSearch
      selectedUsername={selectedUsername}
      compact={compact}
      isLoading={isLoading}
      onRepeat={() => setRequestVersion(version => version + 1)}
    />
  );
}

export function UsernameSearch({
  selectedUsername,
  compact,
  isLoading = false,
  onRepeat
}: {
  selectedUsername: string;
  compact: boolean;
  isLoading?: boolean;
  onRepeat?: () => void;
}) {
  const router = useRouter();
  const [username, setUsername] = useState(selectedUsername);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUsername(e.target.value.trimStart().trimEnd());
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedUsername = cleanUsername(username);
    if (!cleanedUsername || isLoading || !router.isReady) return;

    if (cleanedUsername === selectedUsername) {
      setUsername(selectedUsername);
      onRepeat?.();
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
      className={compact ? 'w-full sm:max-w-xs' : 'mb-6 w-full max-w-md'}
    >
      <InputGroup
        className={
          compact
            ? 'h-11 rounded-xl bg-panel p-1'
            : 'h-14 rounded-2xl bg-card p-1.5 shadow-lg shadow-navigation/20 dark:bg-card'
        }
      >
        <InputGroupInput
          type='search'
          id='searchInput'
          name='q'
          placeholder='Chess.com username'
          className='h-full pl-3 md:text-base'
          onChange={handleTextChange}
          value={username}
          autoComplete='off'
          autoCorrect='off'
          spellCheck={false}
          enterKeyHint='search'
          autoFocus
          ref={inputRef}
          aria-label='Chess.com username'
        />
        <Button
          type='submit'
          disabled={isLoading || !username.trim() || !router.isReady}
          id='searchButton'
          aria-label='Search'
          size={compact ? 'icon-sm' : 'icon-lg'}
          className={
            compact
              ? 'rounded-lg'
              : 'rounded-xl disabled:bg-primary/15 disabled:text-primary/80 disabled:opacity-100'
          }
        >
          <SearchIcon className='size-5' />
        </Button>
      </InputGroup>
    </form>
  );
}
