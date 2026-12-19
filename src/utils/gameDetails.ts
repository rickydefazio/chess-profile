import type { ArchivedGame } from '@/types';

export function gameDetails(game: ArchivedGame) {
  if (!game.pgn && !game.eco)
    return { opening: game.opening, moves: game.moves };
  const pgn = game.pgn ?? '';
  const ecoUrl = game.eco ?? pgn.match(/^\[ECOUrl "([^"]+)"\]/m)?.[1];
  const slug = ecoUrl?.match(/\/openings\/([^/?#]+)/)?.[1];
  const opening =
    game.opening ||
    pgn.match(/^\[Opening "([^"]+)"\]/m)?.[1] ||
    slug?.replace(/(?:-|\.\.\.)\d+\..*$/, '').replaceAll('-', ' ') ||
    pgn.match(/^\[ECO "([^"]+)"\]/m)?.[1];
  // Chess.com repeats the move number before Black's move in clock-annotated PGNs.
  const moves = pgn.replace(/^\[.*$/gm, '').replace(/\{[^}]*\}|;[^\n]*/g, '');
  const last = moves.match(/\b\d+\.(?!\.)/g)?.at(-1);
  return { opening, moves: last ? parseInt(last, 10) : undefined };
}

function side({ username, rating, result }: ArchivedGame['white']) {
  return { username, rating, result };
}

// Keep only what the three archive consumers use, including History's PGN fields.
export function compactGame(game: ArchivedGame): ArchivedGame {
  return {
    uuid: game.uuid,
    url: game.url,
    time_control: game.time_control,
    end_time: game.end_time,
    time_class: game.time_class,
    rules: game.rules,
    rated: game.rated,
    white: side(game.white),
    black: side(game.black),
    ...gameDetails(game)
  };
}
