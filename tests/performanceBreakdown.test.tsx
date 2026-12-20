import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { calculatePerformance } from '@/domain/statistics';
import PerformanceBreakdown from '@/features/overview/components/PerformanceBreakdown';

test('performance shows static counts for supported modes without dialog controls', () => {
  const records = {
    chess_rapid: { record: { win: 12, draw: 0, loss: 3 } },
    chess_blitz: { record: { win: 0, draw: 2, loss: 4 } },
    chess_daily: { record: { win: 9, draw: 9, loss: 9 } }
  };
  const { container } = render(
    <PerformanceBreakdown summary={calculatePerformance(records)} />
  );
  expect(
    container.querySelector('button,[aria-haspopup],[role=button],[tabindex]')
  ).toBeNull();

  for (const [label, count] of [
    ['Wins', '12'],
    ['Draws', '2'],
    ['Losses', '7']
  ]) {
    const term = screen.getByText(label, { selector: 'dt' });
    expect(term.nextElementSibling?.tagName).toBe('DD');
    expect(term.nextElementSibling?.textContent).toBe(count);
  }
});

test('performance shows proportional outcomes and avoids percentages for empty records', () => {
  const summary = calculatePerformance({
    chess_blitz: { record: { win: 5, draw: 1, loss: 2 } }
  });
  const { container, rerender } = render(
    <PerformanceBreakdown summary={summary} />
  );
  expect(
    [
      ...container.querySelectorAll<HTMLElement>('[aria-hidden=true] > span')
    ].map(span => span.style.flexGrow)
  ).toStrictEqual(['5', '1', '2']);

  for (const percent of ['62.5%', '12.5%', '25.0%'])
    expect(screen.getByText(percent)).toBeDefined();

  const wins = calculatePerformance({
    chess_bullet: { record: { win: 1000, draw: 0, loss: 0 } }
  });
  rerender(<PerformanceBreakdown summary={wins} />);
  expect(screen.getByText('1,000')).toBeDefined();
  expect(screen.getByText('100.0%')).toBeDefined();
  rerender(<PerformanceBreakdown summary={calculatePerformance({})} />);
  expect(screen.getByText(/No games/)).toBeDefined();
  expect(container.textContent).not.toMatch(/%|NaN/);
});
