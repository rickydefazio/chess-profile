export default function normalizeUsername(username: string) {
  return username.trim().replace(/\s+/g, '-').toLowerCase();
}
