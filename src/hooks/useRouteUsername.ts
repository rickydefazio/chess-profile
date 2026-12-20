import normalizeUsername from '@/domain/username';
import { useRouter } from 'next/router';
import { useSyncExternalStore } from 'react';

// useRouter already subscribes to route changes. Keep the static HTML and
// first hydration render identical until the username query is available.
const subscribe = () => () => {};

export default function useRouteUsername() {
  const { query, isReady } = useRouter();
  const ready = useSyncExternalStore(
    subscribe,
    () => isReady,
    () => false
  );

  if (!ready) return null;

  return typeof query.username === 'string'
    ? normalizeUsername(query.username)
    : '';
}
