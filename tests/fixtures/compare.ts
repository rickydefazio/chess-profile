export const now = Date.UTC(2026, 11, 12, 14) / 1000;
export const player = { username: 'rdefazio', rating: 1272 };
export const opponent = { username: 'Chapaev136', rating: 1276 };
const loss = {
  uuid: 'nov14',
  url: 'https://www.chess.com/game/live/14',
  end_time: Date.UTC(2026, 10, 14, 17) / 1000,
  rated: true,
  rules: 'chess',
  time_class: 'rapid',
  time_control: '600+5',
  white: { ...player, result: 'checkmated' },
  black: { ...opponent, result: 'win' },
  opening: 'Englund Gambit',
  pgn: '24. Kf1 Qg2# 0-1'
};
const win = {
  ...loss,
  uuid: 'nov6',
  url: 'https://www.chess.com/game/live/6',
  end_time: loss.end_time - 8 * 86400,
  white: { ...opponent, result: 'resigned' },
  black: { ...player, result: 'win' }
};
export const novemberGames = [win, loss, { ...win, rated: false }];
