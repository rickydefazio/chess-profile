import { render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import GameScorecard from '@/components/GameScorecard';
import GameRow from '@/features/history/components/GameRow';
import type { HistoryGame } from '@/types/domain';
import { baseGame } from '../fixtures/historyGame';

test('GameRow displays the player rating instead of a UTC timestamp', () => {
  render(
    <GameRow
      game={baseGame}
      expanded={false}
      toggle={vi.fn()}
    />
  );
  const row = screen.getByRole('button');
  expect(row.textContent).toContain('1542');
  expect(row.textContent).not.toContain('21:05');
});

test('GameRow identifies the profile player’s side and the opposing player’s rating', () => {
  for (const [game, side] of [
    [baseGame, 'Black'],
    [
      {
        ...baseGame,
        color: 'white',
        white: baseGame.black,
        black: baseGame.white
      },
      'White'
    ]
  ] as const) {
    const { unmount } = render(
      <GameRow
        game={game}
        expanded={false}
        toggle={vi.fn()}
      />
    );
    expect(screen.getByRole('button').textContent).toMatch(
      /^Opponent \(1520\)/
    );
    expect(screen.getByTitle('Played as ' + side).textContent).toBe(
      'Played as ' + side
    );
    unmount();
  }
});

test('Scorecard links to Chess.com review only when a game URL is available', () => {
  const url = 'https://www.chess.com/game/live/123456789';
  const { rerender } = render(<GameScorecard game={{ ...baseGame, url }} />);
  const name = 'Review Game on Chess.com';
  const review = screen.getByRole('link', { name });
  expect(review.getAttribute('href')).toBe(url);
  expect(review.getAttribute('target')).toBe('_blank');
  expect(review.getAttribute('rel')).toBe('noopener noreferrer');
  expect(within(review).getByText(name)).toBeDefined();
  rerender(<GameScorecard game={baseGame} />);
  expect(screen.queryByRole('link', { name })).toBeNull();
  expect(screen.queryByText(name)).toBeNull();
});

test('scorecard always shows White, the White–Black score, then Black', () => {
  for (const [color, outcome, score] of [
    ['black', 'win', '0–1'],
    ['black', 'loss', '1–0'],
    ['black', 'draw', '½–½'],
    ['white', 'win', '1–0'],
    ['white', 'loss', '0–1'],
    ['white', 'draw', '½–½']
  ] as const) {
    const game = { ...baseGame, color, outcome };
    const { unmount } = render(<GameScorecard game={game} />);
    const text = screen.getByRole('group', {
      name: 'Game Details'
    }).textContent;
    expect(text).toMatch(new RegExp('Opponent.*' + score + '.*Example'));
    expect(text).toMatch(/Sicilian Defense.*38 Moves/);
    unmount();
  }
});

test('History actions preserve the viewed color and mode, with accessible mobile labels', () => {
  for (const mode of ['rapid', 'blitz', 'bullet'] as const) {
    for (const color of ['white', 'black'] as const) {
      const url = 'https://www.chess.com/game/live/456';
      const game: HistoryGame = {
        ...baseGame,
        color,
        mode: `chess_${mode}`,
        url
      };
      const first = game[color].username;
      const second = game[color === 'white' ? 'black' : 'white'].username;
      const { unmount } = render(
        <GameRow
          game={game}
          expanded
          toggle={vi.fn()}
        />
      );
      const links = screen.getAllByRole('link');
      expect(links).toHaveLength(2);
      const [review, compare] = links;
      expect(screen.getByRole('button').compareDocumentPosition(review)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
      expect(review.getAttribute('href')).toBe(url);
      expect(review.getAttribute('aria-label')).toBe(
        'Review Game on Chess.com'
      );
      expect(compare.getAttribute('aria-label')).toBe(
        `Compare ${first} With ${second}`
      );
      expect(compare.getAttribute('href')).toBe(
        `/compare?username=${first.toLowerCase()}&opponent=${second.toLowerCase()}&mode=${mode}`
      );
      expect(compare.hasAttribute('target')).toBe(false);

      for (const link of links)
        expect(link.classList.contains('min-h-11')).toBe(true);

      expect(within(review).getByText('Review Game ↗')).toBeDefined();
      expect(within(compare).getByText('Compare Players')).toBeDefined();
      expect(within(compare).getByText('Compare With ' + second)).toBeDefined();
      unmount();
    }
  }
});

test('missing review URL leaves Compare alone and meetings never link back to Compare', () => {
  const { rerender } = render(<GameScorecard game={baseGame} />);
  expect(screen.getByRole('link').getAttribute('href')).toMatch(
    /^\/compare\?username=example/
  );
  const url = 'https://www.chess.com/game/live/456';
  rerender(
    <GameScorecard
      game={{ ...baseGame, url }}
      showCompare={false}
    />
  );
  expect(screen.getByRole('link').getAttribute('href')).toBe(url);
  expect(screen.getByRole('link').getAttribute('aria-label')).toBe(
    'Review Game on Chess.com'
  );
});
