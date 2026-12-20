export default function normalizeUsername(username: string) {
  return username.trim().replace(/\s+/g, '-').toLowerCase();
}

export function parsePlayerInput(value: unknown) {
  if (typeof value !== 'string') return '';

  const input = value.trim().replace(/^@/, '');
  const member = input.match(
    /^(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:member|player)\/([^/?#]+)\/?(?:[?#].*)?$/i
  );
  const name = normalizeUsername(member?.[1] ?? input);

  return /^[a-z0-9_-]{1,100}$/.test(name) ? name : '';
}
