import { useEffect, useState } from 'react';
import cleanUsername from '@/utils/cleanUsername';

export default function CopyProfileLinkButton({ username }: { username: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timeout = setTimeout(() => setStatus('idle'), 3000);
    return () => clearTimeout(timeout);
  }, [status]);

  const copyLink = async () => {
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set('username', cleanUsername(username));

    try {
      await navigator.clipboard.writeText(url.toString());
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  };

  return (
    <>
      <button type='button' className='btn btn-outline' onClick={copyLink}>
        {status === 'copied' ? 'Link copied!' : 'Copy link'}
      </button>
      <span role='status' className={status === 'error' ? 'w-full text-sm' : 'sr-only'}>
        {status === 'copied' && 'Profile link copied to clipboard.'}
        {status === 'error' && 'Unable to copy. Copy the link from your address bar.'}
      </span>
    </>
  );
}
