import useSavedProfile from '@/hooks/useSavedProfile';
import { compareUrl, handle } from '@/utils/compare';
import {
  ArrowLeftRight,
  ChessKnight,
  History,
  LayoutDashboard
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';

const items = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/history', label: 'History', icon: History },
  { href: '/compare', label: 'Compare', icon: ArrowLeftRight }
] as const;

export default function Navigation() {
  const { pathname, query } = useRouter();
  const username =
    typeof query.username === 'string' ? query.username : undefined;
  const saved = useSavedProfile();
  const destination = (path: string) => {
    if (path === '/compare')
      return compareUrl(
        saved || (pathname === '/compare' ? '' : handle(username))
      );
    return username ? { pathname: path, query: { username } } : path;
  };

  return (
    <header className='border-b border-border bg-navigation/80'>
      <nav
        aria-label='Primary'
        className='mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 min-[360px]:px-4 sm:h-18 sm:px-6'
      >
        <Link
          href='/'
          aria-label='Chess Profile home'
          className='flex shrink-0 items-center gap-3 rounded-xl text-xl font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'
        >
          <span className='grid size-9 place-items-center rounded-xl bg-linear-to-br from-primary to-secondary text-navigation sm:size-10'>
            <ChessKnight aria-hidden='true' className='size-6 sm:size-7' />
          </span>
          <span className='hidden sm:inline'>
            Chess <span className='text-primary'>Profile</span>
          </span>
        </Link>

        <ul className='flex h-full items-stretch gap-1 min-[360px]:gap-2 sm:gap-4'>
          {items.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={destination(href)}
                aria-current={pathname === href ? 'page' : undefined}
                className='relative flex h-full items-center justify-center gap-2 px-1.5 text-sm font-medium text-foreground/75 transition-colors after:absolute after:inset-x-1 after:bottom-0 after:h-[3px] after:rounded-t-full hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring aria-[current=page]:bg-linear-to-t aria-[current=page]:from-primary/10 aria-[current=page]:to-transparent aria-[current=page]:text-primary aria-[current=page]:after:bg-primary min-[360px]:px-2 min-[480px]:px-3 sm:px-4'
              >
                <Icon
                  aria-hidden='true'
                  className='hidden size-4 min-[480px]:block'
                />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
