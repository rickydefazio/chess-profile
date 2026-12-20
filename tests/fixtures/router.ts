import { vi } from 'vitest';

export function createRouter(path = '/') {
  function navigate(url: string) {
    const parsed = new URL(url, 'https://chess.example');
    router.pathname = parsed.pathname;
    router.asPath = url;
    router.query = Object.fromEntries(parsed.searchParams);
  }

  const router = {
    isReady: true,
    pathname: '/',
    asPath: path,
    query: {} as Record<string, string>,
    navigate,
    push: vi.fn(navigate),
    replace: vi.fn(navigate),
    events: { on: vi.fn(), off: vi.fn() }
  };
  navigate(path);

  return router;
}
