import { useSyncExternalStore } from 'react';
import { handle } from '@/utils/compare';

const key = 'chess-profile.myUsername';

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener(key, refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener(key, refresh);
  };
}

function read() {
  try {
    return handle(localStorage.getItem(key));
  } catch {
    return '';
  }
}

export function saveProfile(username: string) {
  try {
    if (username) localStorage.setItem(key, username);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(key));
    return true;
  } catch {
    return false;
  }
}

export default function useSavedProfile() {
  return useSyncExternalStore(subscribe, read, () => '');
}
