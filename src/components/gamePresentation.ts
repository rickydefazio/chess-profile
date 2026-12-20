export const outcomeColors = {
  win: 'text-[#65ee98]',
  draw: 'text-[#cdcfde]',
  loss: 'text-[#ff8587]'
};

export const sideColors = {
  white: 'bg-foreground text-[#474b5d]',
  black: 'border bg-navigation text-[#abadc1]'
};

export function moveCount(n: number) {
  return n + (n === 1 ? ' Move' : ' Moves');
}

export function formatTimeControl(value?: string) {
  if (!value) return;

  if (!/^\d+(\+\d+)?$/.test(value)) return value;

  const [seconds, increment] = value.split('+').map(Number);
  const base = seconds % 60 ? seconds + ' sec' : seconds / 60;

  return increment
    ? base + ' | ' + increment
    : seconds % 60
      ? base
      : base + ' min';
}
