import { Button } from '@/components/ui/button';
import { Check, Link2 } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function CopyLinkButton({ href }: { href: string }) {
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
        className='hover:bg-muted hover:text-foreground h-10 min-w-28 rounded-xl bg-transparent'
        onClick={copyLink}
      >
        {status === 'copied' ? <Check /> : <Link2 />}
        {status === 'copied' ? 'Copied!' : 'Copy Link'}
      </Button>
      <span
        role='status'
        className={
          status === 'error' ? 'text-accent w-full text-sm' : 'sr-only'
        }
      >
        {status === 'copied' && 'Link copied to clipboard.'}
        {status === 'error' &&
          'Unable to copy. Copy the link from your address bar.'}
      </span>
    </>
  );
}
