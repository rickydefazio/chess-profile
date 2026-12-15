import { useEffect, useRef, useState } from 'react';
import type { Profile, StatsWithCalculated, WinStreaks } from '@/types';
import cleanUsername from '@/utils/cleanUsername';
import { CircleAlert, SearchIcon } from 'lucide-react';
import { InputGroup, InputGroupInput } from '@/components/ui/input-group';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/router';
import { fetchProfile } from '@/utils/playerRequests';

interface UsernameSearchProps {
  selectedUsername: string;
  compact: boolean;
  error?: React.ReactNode;
  isLoading?: boolean;
  onRepeat?: () => void;
}

interface SearchProps extends Omit<UsernameSearchProps, 'onRepeat'> {
  isLoading: boolean;
  setProfile: React.Dispatch<React.SetStateAction<Profile | undefined>>;
  setStats: React.Dispatch<
    React.SetStateAction<StatsWithCalculated | undefined>
  >;
  setWinStreaks: React.Dispatch<React.SetStateAction<WinStreaks | null>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setNotFound: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function Search({
  selectedUsername,
  compact,
  isLoading,
  error,
  setProfile,
  setStats,
  setIsLoading,
  setNotFound,
  setWinStreaks
}: SearchProps) {
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    if (!selectedUsername) return;

    const controller = new AbortController();
    setProfile(undefined);
    setStats(undefined);
    setWinStreaks(null);
    setNotFound(false);

    setIsLoading(true);

    const loadProfile = async () => {
      try {
        const data = await fetchProfile(selectedUsername, controller.signal);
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
      error={error}
      onRepeat={() => setRequestVersion(version => version + 1)}
    />
  );
}

export function UsernameSearch({
  selectedUsername,
  compact,
  isLoading = false,
  error,
  onRepeat
}: UsernameSearchProps) {
  const router = useRouter();
  const [username, setUsername] = useState(selectedUsername);
  const showError = !!error && cleanUsername(username) === selectedUsername;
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
      className={compact ? 'w-full sm:max-w-xs' : 'min-h-20 w-full max-w-md'}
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
          placeholder='Chess.com Username'
          className='h-full pl-3 md:text-base'
          onChange={handleTextChange}
          value={username}
          autoComplete='off'
          autoCorrect='off'
          spellCheck={false}
          enterKeyHint='search'
          autoFocus
          ref={inputRef}
          aria-label='Chess.com Username'
          aria-describedby={showError ? 'search-error' : undefined}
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
      {showError && (
        <p
          id='search-error'
          role='alert'
          className='mt-3 flex items-center justify-center gap-2 px-2 text-sm text-rose-200'
        >
          <CircleAlert
            aria-hidden='true'
            className='size-4 shrink-0 text-rose-300'
          />
          <span>{error}</span>
        </p>
      )}
    </form>
  );
}
