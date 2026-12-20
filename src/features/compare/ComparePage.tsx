import { parsePlayerInput } from '@/domain/username';
import { compareUrl } from '@/lib/compareUrl';
import ModeSelector from '@/components/ModeSelector';
import Matchup from '@/features/compare/components/Matchup';
import { createArchiveLoader } from '@/features/compare/hooks/useCompareArchive';
import useCompareProfile, {
  createProfileLoader
} from '@/features/compare/hooks/useCompareProfile';
import useRouteUsername from '@/hooks/useRouteUsername';
import { parseCompareSelection, type Selection } from './routing';
import { pageTitle } from '@/lib/pageTitle';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';

export default function Compare() {
  const username = useRouteUsername();

  if (username === null)
    return (
      <>
        <Head>
          <title>{pageTitle('Compare')}</title>
        </Head>
        <main
          className='flex-1'
          aria-busy='true'
        />
      </>
    );

  return <Comparison />;
}

const options = { shallow: true, scroll: false };

function Comparison() {
  const router = useRouter();
  const current = parseCompareSelection(router.query);
  const { username, opponent, mode, error } = current;
  const [lookup] = useState(createProfileLoader);
  const first = useCompareProfile(username, mode, lookup);
  const second = useCompareProfile(opponent, mode, lookup);
  const [loadArchive] = useState(createArchiveLoader);
  const focus = useRef('');
  const [reset, setReset] = useState(0);

  // A same-page click on the Compare tab also discards an unfinished draft.
  const { events } = router;
  useEffect(() => {
    function fresh(url: string, { shallow }: { shallow: boolean }) {
      if (!shallow && url === compareUrl()) setReset(n => n + 1);
    }

    events.on('routeChangeComplete', fresh);

    return () => events.off('routeChangeComplete', fresh);
  }, [events]);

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

  function navigate(players: Selection) {
    const url = compareUrl(players.username, players.opponent, players.mode);

    if (url !== router.asPath) void router.push(url, undefined, options);
  }

  const duplicate =
    !!first.name &&
    parsePlayerInput(first.name) === parsePlayerInput(second.name);
  const subject =
    first.name && second.name && !duplicate
      ? `${first.name} vs ${second.name}`
      : first.name || second.name || undefined;

  return (
    <>
      <Head>
        <title>{pageTitle('Compare', subject)}</title>
      </Head>
      <main className='[&_h2]:text-foreground [&_:is(button,select):focus-visible]:outline-ring mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-3 py-4 text-sm tabular-nums min-[360px]:px-4 sm:gap-4 sm:px-6 sm:py-6 [&_:is(button,select):focus-visible]:outline-2 [&_h2]:flex [&_h2]:items-center [&_h2]:gap-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:tracking-tight sm:[&_h2]:text-[17px]'>
        <div className='flex flex-col justify-between gap-3 sm:flex-row sm:items-center'>
          <h1 className='text-[21px] font-bold tracking-tight sm:text-[25px]'>
            Compare Players
          </h1>
          <ModeSelector
            hideAll
            aria-label='Game Format'
            value={mode}
            onValueChange={value => {
              if (value !== 'all')
                navigate({ username, opponent, mode: value });
            }}
          />
        </div>
        <Matchup
          key={[username, opponent, error, reset].join(':')}
          selection={current}
          first={first}
          second={second}
          loadArchive={loadArchive}
          lookup={lookup}
          confirm={(players, side) => {
            const player = side === 'username' ? first : second;

            if (current[side] === players[side] && player.error) player.retry();

            if (current[side] !== players[side]) focus.current = side;

            navigate(players);
          }}
        />
        {(username || opponent) && (
          <button
            className='text-primary min-h-11 self-end text-xs font-semibold hover:underline sm:text-[13px]'
            onClick={() => void router.push(compareUrl(), undefined, options)}
          >
            New Comparison
          </button>
        )}
      </main>
    </>
  );
}
