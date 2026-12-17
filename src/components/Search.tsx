import { useEffect, useRef, useState } from 'react';
import type { Profile, StatsWithCalculated, WinStreaks } from '@/types';
import cleanUsername from '@/utils/cleanUsername';
import { CircleAlert, History, SearchIcon, X } from 'lucide-react';
import { InputGroup, InputGroupInput } from '@/components/ui/input-group';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/router';
import { fetchProfile } from '@/utils/playerRequests';
import {
  clearRecentPlayers,
  readRecentPlayers,
  rememberPlayer,
  removeRecentPlayer
} from '@/utils/recentPlayers';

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

  const search = async (value: string) => {
    const cleanedUsername = cleanUsername(value);
    if (!cleanedUsername || isLoading || !router.isReady) return;

    rememberPlayer(cleanedUsername);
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
      onSubmit={event => {
        event.preventDefault();
        void search(username);
      }}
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
      {!compact && !selectedUsername && <RecentPlayers onSelect={search} />}
    </form>
  );
}

function RecentPlayers({ onSelect }: { onSelect: (player: string) => void }) {
  const [players, setPlayers] = useState(readRecentPlayers);
  if (!players.length) return null;

  return (
    <div role='group' aria-labelledby='recent-players' className='mt-5'>
      <div className='flex items-center justify-center gap-3 text-sm font-medium'>
        <span
          id='recent-players'
          className='flex items-center gap-1.5 text-foreground/75'
        >
          <History aria-hidden className='size-4' />
          Recently viewed
        </span>
        <span aria-hidden className='h-3.5 w-px bg-foreground/20' />
        <button
          type='button'
          onClick={() => setPlayers(clearRecentPlayers())}
          className='-mx-1 rounded px-1 py-2 text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring'
        >
          Clear all
        </button>
      </div>
      <div className='mt-1.5 flex flex-wrap justify-center gap-2'>
        {players.map(player => (
          <div
            key={player}
            className='flex max-w-full items-center rounded-full border border-secondary/25 bg-secondary/10 text-sm font-medium'
          >
            <button
              type='button'
              onClick={() => onSelect(player)}
              className='truncate rounded-l-full py-2 pl-2.5 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-ring'
            >
              <span aria-hidden className='text-secondary'>
                @
              </span>
              {player}
            </button>
            <button
              type='button'
              aria-label={`Remove ${player} from recently viewed`}
              onClick={() => setPlayers(removeRecentPlayer(player))}
              className='mr-0.5 grid size-8 shrink-0 place-items-center rounded-full text-foreground/65 transition-colors hover:bg-primary/15 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring'
            >
              <X aria-hidden className='size-4' />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
