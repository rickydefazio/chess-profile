import { parsePlayerInput } from '@/domain/username';
import { profileErrorMessage } from '@/lib/api/playerRequests';
import { useEffect, useRef, useState } from 'react';
import { duplicateError, usernameError, type Selection } from '../routing';
import type { ComparePlayer, ProfileLoader } from './useCompareProfile';

export type Side = 'username' | 'opponent';
export type PlayerSelectionProps = {
  selection: Selection & { error: string };
  first: ComparePlayer;
  second: ComparePlayer;
  lookup: ProfileLoader;
  confirm: (players: Selection, side: Side) => void;
};

export default function usePlayerSelection({
  selection,
  first,
  second,
  lookup,
  confirm
}: PlayerSelectionProps) {
  const { username, opponent, mode, error } = selection;
  const duplicate =
    !!first.name &&
    parsePlayerInput(first.name) === parsePlayerInput(second.name);
  const required = !username
    ? 'username'
    : !opponent || duplicate
      ? 'opponent'
      : null;
  const [editing, setEditing] = useState<Side | null>(null);
  const side = editing ?? required;
  const players = { username: first, opponent: second };
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState(error);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const activeMode = useRef(mode);
  const restore = useRef<Side | null>(null);

  useEffect(() => {
    activeMode.current = mode;
  }, [mode]);

  useEffect(() => {
    request.current = null;

    if (side) {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    } else if (restore.current) {
      document
        .getElementById('change-' + restore.current)
        ?.focus({ preventScroll: true });
      restore.current = null;
    }

    return () => request.current?.abort();
  }, [side]);

  function edit(next: Side | null) {
    request.current?.abort();
    setBusy(false);
    setProblem('');
    setDraft(next ? players[next].name : '');
    setEditing(next);
  }

  function cancel() {
    restore.current = side;
    edit(null);

    if (required) input.current?.focus();
  }

  const other = side === 'username' ? 'opponent' : 'username';

  async function choose(value: string) {
    if (!side || busy) return;

    const name = parsePlayerInput(value);
    setDraft(value);

    if (
      !name ||
      name === parsePlayerInput(players[other].name) ||
      name === selection[other]
    ) {
      setProblem(!name ? usernameError : duplicateError);
      input.current?.focus();

      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setProblem('');
    setBusy(true);

    try {
      const [profile, peer] = await Promise.all([
        lookup(name),
        // A failed linked profile must remain editable, even if both failed.
        selection[other] && !players[other].error
          ? lookup(selection[other]).catch(() => undefined)
          : undefined
      ]);

      if (controller.signal.aborted) return;

      const resolved = parsePlayerInput(profile.profile.username);

      if (peer && resolved === parsePlayerInput(peer.profile.username)) {
        setProblem(duplicateError);
        input.current?.focus();

        return;
      }

      restore.current = side;
      confirm(
        { username, opponent, mode: activeMode.current, [side]: resolved },
        side
      );
      edit(null);
    } catch (error) {
      if (controller.signal.aborted) return;

      setProblem(profileErrorMessage(error));
      input.current?.focus();
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function changeDraft(value: string) {
    setDraft(value);
    setProblem('');
  }

  return {
    side,
    edit,
    input,
    draft,
    changeDraft,
    busy,
    problem: problem || (duplicate ? duplicateError : ''),
    canCancel: Boolean(editing || busy || draft),
    hasOther: Boolean(selection[other]),
    cancel,
    choose
  };
}
