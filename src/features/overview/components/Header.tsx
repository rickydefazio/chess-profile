import { ChessKnight } from 'lucide-react';

export default function Header() {
  return (
    <header className='mb-7 text-center'>
      <h1 className='flex items-center justify-center gap-2 text-3xl font-bold tracking-tight min-[360px]:text-4xl sm:gap-3 sm:text-5xl'>
        <ChessKnight
          aria-hidden='true'
          strokeWidth={1.75}
          className='text-secondary size-[1.1em]'
        />
        <span>
          Chess <span className='text-primary'>Profile</span>
        </span>
      </h1>
      <p className='text-foreground/85 mt-4 text-balance'>
        Explore any <strong>Chess.com</strong> player’s stats and performance.
      </p>
    </header>
  );
}
