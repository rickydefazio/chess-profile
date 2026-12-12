import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import ModeSelector from '@/components/ModeSelector';
import Matchup from '@/components/compare/Matchup';
import useRouteUsername from '@/hooks/useRouteUsername';
import useSavedProfile, { saveProfile } from '@/hooks/useSavedProfile';
import useCompareProfile, { createLookup } from '@/hooks/useCompareProfile';
import useCompareArchive from '@/hooks/useCompareArchive';
import { compareUrl, handle, selection, type Selection } from '@/utils/compare';

export default function Compare() {
  const username = useRouteUsername();
  if (username === null) return <main className='flex-1' aria-busy='true' />;
  return <Comparison />;
}

const options = { shallow: true, scroll: false };

function Comparison() {
  const router = useRouter();
  const saved = useSavedProfile();
  const current = selection(router.query, saved);
  const { username, opponent, mode, error } = current;
  const [lookup] = useState(createLookup);
  const first = useCompareProfile(username, mode, lookup);
  const second = useCompareProfile(opponent, mode, lookup);
  const archive = useCompareArchive(username);
  const focus = useRef('');
  const [notice, setNotice] = useState('');
  const [reset, setReset] = useState(0);

  // A same-page click on the Compare tab also discards an unfinished draft.
  const { events } = router;
  useEffect(() => {
    function fresh(url: string, { shallow }: { shallow: boolean }) {
      if (!shallow && url === compareUrl(saved)) setReset(n => n + 1);
    }
    events.on('routeChangeComplete', fresh);
    return () => events.off('routeChangeComplete', fresh);
  }, [events, saved]);

  const canonical = compareUrl(username, opponent, mode);
  useEffect(() => {
    if (!error && router.asPath !== canonical)
      void router.replace(canonical, undefined, options);
  }, [router, canonical, error]);

  useEffect(() => {
    if (focus.current && username && opponent) {
      document
        .getElementById('change-' + focus.current)
        ?.focus({ preventScroll: true });
    }
    focus.current = '';
  }, [username, opponent]);

  function persist(name: string) {
    setNotice(
      saveProfile(name)
        ? ''
        : 'Your browser blocked changes to the saved profile.'
    );
  }

  function navigate(players: Selection) {
    const url = compareUrl(players.username, players.opponent, players.mode);
    if (url !== router.asPath) void router.push(url, undefined, options);
  }

  return (
    <main className='mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-3 py-4 text-sm tabular-nums min-[360px]:px-4 sm:gap-4 sm:px-6 sm:py-6 [&_h2]:flex [&_h2]:items-center [&_h2]:gap-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground sm:[&_h2]:text-[17px] [&_:is(button,select):focus-visible]:outline-2 [&_:is(button,select):focus-visible]:outline-ring'>
      <div className='flex flex-col justify-between gap-3 sm:flex-row sm:items-center'>
        <h1 className='text-[21px] font-bold tracking-tight sm:text-[25px]'>
          Compare players
        </h1>
        <ModeSelector
          hideAll
          aria-label='Game mode'
          value={mode}
          onValueChange={value => {
            if (value !== 'all') navigate({ username, opponent, mode: value });
          }}
        />
      </div>
      <Matchup
        key={[username, opponent, error, reset].join(':')}
        selection={current}
        first={first}
        second={second}
        saved={saved}
        archive={archive}
        lookup={lookup}
        confirm={(players, side, save) => {
          const player = side === 'username' ? first : second;
          if (current[side] === players[side] && player.error) player.retry();
          if (current[side] !== players[side]) focus.current = side;
          navigate(players);
          if (save) persist(players.username);
        }}
      />
      <div className='flex flex-wrap items-center justify-end gap-x-4 text-xs font-semibold sm:text-[13px] [&_button]:min-h-11 [&_button:hover]:underline'>
        {saved && (
          <button
            className='mr-auto text-[#c0c0ce]'
            onClick={() => persist('')}
          >
            Clear saved profile
          </button>
        )}
        {saved && saved !== handle(first.name) && (
          <button
            className='text-primary'
            onClick={() => {
              focus.current = 'username';
              navigate({
                username: saved,
                opponent: saved === handle(second.name) ? '' : opponent,
                mode
              });
            }}
          >
            Use my profile
          </button>
        )}
        {(username || opponent) && (
          <button
            className='text-primary'
            onClick={() => {
              if (username === saved && !opponent) setReset(n => n + 1);
              navigate({ username: saved, opponent: '', mode: 'chess_rapid' });
            }}
          >
            New comparison
          </button>
        )}
      </div>
      {notice && <p role='alert'>{notice}</p>}
    </main>
  );
}
