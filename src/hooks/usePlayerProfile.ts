import { fetchProfile, profileErrorMessage } from '@/lib/api/playerRequests';
import type { PlayerData } from '@/types/domain';
import { useEffect, useState } from 'react';

export type ProfileLookup = (username: string) => Promise<PlayerData>;

type ProfileRequest =
  | { status: 'idle' }
  | { status: 'loading'; username: string }
  | { status: 'success'; username: string; player: PlayerData }
  | { status: 'error'; username: string; message: string };

export type PlayerProfileState = {
  attempt: number;
  retry: () => void;
} & (
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; player: PlayerData }
  | { status: 'error'; message: string }
);

function select(username: string, request: ProfileRequest) {
  if (!username) return { status: 'idle' as const };

  if (request.status === 'idle' || request.username !== username)
    return { status: 'loading' as const };

  if (request.status === 'success')
    return { status: 'success' as const, player: request.player };

  if (request.status === 'error')
    return { status: 'error' as const, message: request.message };

  return { status: 'loading' as const };
}

// `lookup` shares one promise across Compare. Aborting it would cancel the
// other slot, so cancellation only drops this consumer's result. A direct
// load owns its request and aborts it when the player changes.
export default function usePlayerProfile(
  username: string,
  lookup?: ProfileLookup
) {
  const [request, setRequest] = useState<ProfileRequest>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!username) return;

    const controller = new AbortController();
    let active = true;
    const pending = lookup
      ? lookup(username)
      : fetchProfile(username, controller.signal);
    pending.then(
      player => {
        if (!active || controller.signal.aborted) return;

        setRequest({ status: 'success', username, player });
      },
      error => {
        if (!active || controller.signal.aborted) return;

        setRequest({
          status: 'error',
          username,
          message: profileErrorMessage(error)
        });
      }
    );

    return () => {
      active = false;
      controller.abort();
    };
  }, [username, attempt, lookup]);

  function retry() {
    if (!username) return;

    setRequest({ status: 'loading', username });
    setAttempt(n => n + 1);
  }

  return { ...select(username, request), attempt, retry };
}
