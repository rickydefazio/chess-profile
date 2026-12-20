import { useState } from 'react';
import useCompareArchive, {
  type ArchiveLoader
} from '@/features/compare/hooks/useCompareArchive';
import usePlayerSelection, {
  type PlayerSelectionProps,
  type Side
} from '../hooks/usePlayerSelection';
import { readComparePeriod, rememberComparePeriod } from '../periods';
import { Suggestions } from './GameList';
import HeadToHeadResults from './HeadToHeadResults';
import PlayerEditor from './PlayerEditor';
import PlayerIdentity from './PlayerIdentity';
import PlayerStats from './PlayerStats';

export default function Matchup({
  loadArchive,
  ...props
}: PlayerSelectionProps & { loadArchive: ArchiveLoader }) {
  const {
    selection: { username, opponent, mode },
    first,
    second
  } = props;
  const editor = usePlayerSelection(props);
  const { side, edit, choose, busy } = editor;
  const [period, setPeriod] = useState(readComparePeriod);
  const archive = useCompareArchive(username, side ? 90 : period, loadArchive);
  const players = { username: first, opponent: second };

  function identity(key: Side) {
    if (side === key) return <PlayerEditor editor={editor} />;

    return (
      <PlayerIdentity
        player={players[key]}
        side={key}
        mode={mode}
        editing={!!side}
        onEdit={() => edit(key)}
      />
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
