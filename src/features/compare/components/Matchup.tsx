import { parsePlayerInput } from '@/domain/username';
import Image from 'next/image';
import { ChessKnight, ChessRook, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ComparePlayer,
  ProfileLoader
} from '@/features/compare/hooks/useCompareProfile';
import useCompareArchive, {
  type ArchiveLoader
} from '@/features/compare/hooks/useCompareArchive';
import { duplicateError, usernameError, type Selection } from '../routing';
import { readComparePeriod, rememberComparePeriod } from '../periods';
import { gameModeLabel } from '@/domain/modes';
import { profileErrorMessage } from '@/lib/api/playerRequests';
import { Skeleton } from '@/components/ui/skeleton';
import { Suggestions } from './GameList';
import PlayerStats from './PlayerStats';
import HeadToHeadResults from './HeadToHeadResults';

type Side = 'username' | 'opponent';
type Props = {
  selection: Selection & { error: string };
  first: ComparePlayer;
  second: ComparePlayer;
  lookup: ProfileLoader;
  loadArchive: ArchiveLoader;
  confirm: (players: Selection, side: Side) => void;
};

function Portrait({ avatar, right }: { avatar?: string; right: boolean }) {
  const [failed, setFailed] = useState(false);
  const Piece = right ? ChessKnight : ChessRook;

  return (
    <span
      aria-hidden
      className={
        'ring-offset-panel grid size-12 shrink-0 place-items-center overflow-hidden rounded-full ring-2 ring-offset-3 sm:size-15 lg:size-17 ' +
        (right
          ? 'bg-info ring-info/45 text-[#14333e]'
          : 'bg-primary ring-primary/45 text-[#411932]')
      }
    >
      {avatar && !failed ? (
        <Image
          src={avatar}
          alt=''
          width={68}
          height={68}
          unoptimized
          onError={() => setFailed(true)}
          className='size-full object-cover'
        />
      ) : (
        <Piece className='size-7 sm:size-9' />
      )}
    </span>
  );
}

export default function Matchup({
  selection,
  first,
  second,
  lookup,
  loadArchive,
  confirm
}: Props) {
  const { username, opponent, mode, error } = selection;
  const duplicate =
    !!first.name &&
    parsePlayerInput(first.name) === parsePlayerInput(second.name);
  const required = !username
    ? 'username'
    : !opponent || duplicate
      ? 'opponent'
      : null;
  const [editing, setEditing] = useState<Side | null>(null);
  const side = editing ?? required;
  const [period, setPeriod] = useState(readComparePeriod);
  const archive = useCompareArchive(username, side ? 90 : period, loadArchive);
  const players = { username: first, opponent: second };
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState(error);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const activeMode = useRef(mode);
  const restore = useRef<Side | null>(null);

  useEffect(() => {
    activeMode.current = mode;
  }, [mode]);

  useEffect(() => {
    request.current = null;

    if (side) {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    } else if (restore.current) {
      document
        .getElementById('change-' + restore.current)
        ?.focus({ preventScroll: true });
      restore.current = null;
    }

    return () => request.current?.abort();
  }, [side]);

  function edit(next: Side | null) {
    request.current?.abort();
    setBusy(false);
    setProblem('');
    setDraft(next ? players[next].name : '');
    setEditing(next);
  }

  function cancel() {
    restore.current = side;
    edit(null);

    if (required) input.current?.focus();
  }

  const other = side === 'username' ? 'opponent' : 'username';

  async function choose(value: string) {
    if (!side || busy) return;

    const name = parsePlayerInput(value);
    setDraft(value);

    if (
      !name ||
      name === parsePlayerInput(players[other].name) ||
      name === selection[other]
    ) {
      setProblem(!name ? usernameError : duplicateError);
      input.current?.focus();

      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setProblem('');
    setBusy(true);

    try {
      const [profile, peer] = await Promise.all([
        lookup(name),
        // A failed linked profile must remain editable, even if both failed.
        selection[other] && !players[other].error
          ? lookup(selection[other]).catch(() => undefined)
          : undefined
      ]);

      if (controller.signal.aborted) return;

      const resolved = parsePlayerInput(profile.profile.username);

      if (peer && resolved === parsePlayerInput(peer.profile.username)) {
        setProblem(duplicateError);
        input.current?.focus();

        return;
      }

      restore.current = side;
      confirm(
        { username, opponent, mode: activeMode.current, [side]: resolved },
        side
      );
      edit(null);
    } catch (error) {
      if (controller.signal.aborted) return;

      setProblem(profileErrorMessage(error));
      input.current?.focus();
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function identity(key: Side) {
    const player = players[key];
    const right = key === 'opponent';
    const label = right ? 'Opponent' : 'First Player';

    if (side === key)
      return (
        <form
          role='search'
          className='order-last col-span-2 min-w-0 border-t pt-3 sm:order-none sm:col-span-1 sm:border-0 sm:pt-0'
          onSubmit={e => {
            e.preventDefault();
            void choose(draft);
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') cancel();
          }}
        >
          <label
            htmlFor='player-search'
            className='text-[13px] font-semibold'
          >
            {label}
          </label>
          <div className='focus-within:outline-ring mt-1 flex items-center gap-1 rounded-xl border bg-[#21232f] p-1 focus-within:outline-2'>
            <input
              id='player-search'
              ref={input}
              value={draft}
              readOnly={busy}
              onChange={e => {
                setDraft(e.target.value);
                setProblem('');
              }}
              aria-label={label + ' Chess.com Username'}
              placeholder='Chess.com Username'
              autoCapitalize='none'
              autoComplete='off'
              spellCheck={false}
              className='h-9 min-w-0 flex-1 pl-1.5 text-base outline-none placeholder:text-[13px] placeholder:text-[#c0c0ce] sm:text-sm'
            />
            <button
              type='submit'
              disabled={busy}
              className='bg-primary text-primary-foreground min-h-9 rounded-lg px-2.5 text-[13px] font-semibold hover:brightness-110 disabled:opacity-70'
            >
              {busy ? 'Loading…' : selection[other] ? 'Compare' : 'Select'}
            </button>
          </div>
          {(problem || duplicate) && (
            <p
              role='alert'
              className='mt-2 text-xs text-[#ffb1b3]'
            >
              {problem || duplicateError}
            </p>
          )}
          {(editing || busy || draft) && (
            <button
              type='button'
              className='hover:text-primary ml-auto block min-h-9 text-xs font-semibold'
              onClick={cancel}
            >
              Cancel
            </button>
          )}
        </form>
      );

    if (!player.name)
      return (
        <div className='text-center text-[13px] text-[#cdcfde]'>
          Choose an Opponent Next
        </div>
      );

    return (
      <div
        className={
          'flex min-w-0 items-center gap-3 sm:gap-4 ' +
          (side ? '' : 'flex-col text-center ') +
          (right
            ? 'sm:flex-row-reverse sm:text-right'
            : 'sm:flex-row sm:text-left')
        }
      >
        {player.loading ? (
          <Skeleton className='size-12 shrink-0 rounded-full sm:size-15 lg:size-17' />
        ) : (
          <Portrait
            avatar={player.avatar}
            right={right}
          />
        )}
        <div className='min-w-0'>
          <button
            id={'change-' + key}
            aria-label={
              'Change ' +
              (right ? 'Second' : 'First') +
              ' Player, ' +
              player.name
            }
            onClick={() => edit(key)}
            className='inline-flex min-h-8 max-w-full items-center gap-1 rounded-lg text-sm font-bold tracking-tight hover:bg-white/5 min-[360px]:text-[15px] sm:text-lg lg:text-[22px]'
          >
            <span className='wrap-anywhere'>{player.name}</span>
            <ChevronDown className='size-4 shrink-0' />
          </button>
          <div
            className={
              'flex flex-wrap items-center gap-x-1.5 text-xs text-[#cdcfde] ' +
              (side ? '' : 'justify-center ') +
              (right ? 'sm:justify-end' : 'sm:justify-start')
            }
          >
            {player.loading ? (
              <span
                role='status'
                className='flex h-6 items-center sm:h-7'
              >
                <span className='sr-only'>
                  Loading profile for {player.name}…
                </span>
                <Skeleton className='h-4 w-12 sm:w-20' />
              </span>
            ) : player.error ? (
              <span role='alert'>
                Profile unavailable.{' '}
                <button
                  onClick={player.retry}
                  className='text-primary font-semibold'
                >
                  Retry
                </button>
              </span>
            ) : (
              <>
                <strong
                  className={
                    'text-base sm:text-lg ' +
                    (right ? 'text-info' : 'text-primary')
                  }
                >
                  {player.rating ?? 'Unrated'}
                </strong>
                <span className='hidden sm:inline'>{gameModeLabel(mode)}</span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <section
        aria-label='Player Matchup'
        className={
          'matchup grid items-center gap-1.5 rounded-2xl border px-2 py-4 min-[360px]:gap-3 min-[360px]:px-4 sm:min-h-35 sm:gap-6 sm:px-6 lg:px-9 ' +
          (side
            ? 'grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_1fr]'
            : 'grid-cols-[1fr_auto_1fr]')
        }
      >
        {identity('username')}
        <span
          className={
            'ring-background/40 relative grid size-9 place-items-center rounded-full border bg-[#21232f] font-bold italic ring-5 sm:size-12 sm:text-base ' +
            (side ? 'order-1 sm:order-none' : '')
          }
        >
          VS
        </span>
        {identity('opponent')}
      </section>
      {side ? (
        username && (
          <Suggestions
            archive={archive}
            exclude={side === 'username' ? opponent : ''}
            choose={choose}
            busy={busy}
          />
        )
      ) : (
        <>
          <PlayerStats
            first={first}
            second={second}
            mode={mode}
          />
          <HeadToHeadResults
            key={mode}
            first={first}
            second={second}
            archive={archive}
            mode={mode}
            period={period}
            setPeriod={value => {
              setPeriod(value);
              rememberComparePeriod(value);
            }}
          />
        </>
      )}
    </>
  );
}
