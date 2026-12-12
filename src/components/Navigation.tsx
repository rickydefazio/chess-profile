import Link from 'next/link';
import { useRouter } from 'next/router';

const items = [
  { href: '/', label: 'Overview' },
  { href: '/history', label: 'History' },
  { href: '/compare', label: 'Compare' }
] as const;

export default function Navigation() {
  const { pathname, query } = useRouter();
  const username =
    typeof query.username === 'string' ? query.username : undefined;
  const destination = (path: string) =>
    username ? { pathname: path, query: { username } } : path;

  return (
    <header className='border-b border-border bg-navigation'>
      <nav
        aria-label='Primary'
        className='mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-2 px-2 py-2 min-[360px]:px-4 sm:px-6'
      >
        <Link
          href={destination('/')}
          aria-label='Chess Profile home'
          className='flex shrink-0 items-center gap-2 rounded-lg font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'
        >
          <span
            aria-hidden='true'
            className='grid h-9 w-9 place-items-center rounded-lg bg-primary/15 text-2xl leading-none text-primary'
          >
            {'\u265F\uFE0E'}
          </span>
          <span className='hidden sm:inline'>Chess Profile</span>
        </Link>

        <ul className='flex items-center gap-0.5 rounded-xl border border-border bg-card/60 p-1'>
          {items.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={destination(href)}
                aria-current={pathname === href ? 'page' : undefined}
                className='block rounded-lg px-2 py-2 text-sm min-[360px]:px-2.5 font-medium text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-primary/15 aria-[current=page]:text-primary sm:px-4'
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
