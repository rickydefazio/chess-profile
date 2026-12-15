import { Check, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';

export default function CopyProfileLinkButton({ href }: { href: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timeout = setTimeout(() => setStatus('idle'), 3000);
    return () => clearTimeout(timeout);
  }, [status]);

  const copyLink = async () => {
    const url = new URL(href, window.location.origin);

    try {
      await navigator.clipboard.writeText(url.toString());
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  };

  return (
    <>
      <Button
        type='button'
        variant='outline'
        className='h-10 min-w-28 rounded-xl bg-transparent hover:bg-muted hover:text-foreground'
        onClick={copyLink}
      >
        {status === 'copied' ? <Check /> : <Link2 />}
        {status === 'copied' ? 'Copied!' : 'Copy Link'}
      </Button>
      <span
        role='status'
        className={status === 'error' ? 'w-full text-sm text-accent' : 'sr-only'}
      >
        {status === 'copied' && 'Profile link copied to clipboard.'}
        {status === 'error' &&
          'Unable to copy. Copy the link from your address bar.'}
      </span>
    </>
  );
}
