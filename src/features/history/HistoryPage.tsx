import UsernameSearch from '@/components/UsernameSearch';
import useRouteUsername from '@/hooks/useRouteUsername';
import { pageTitle } from '@/lib/pageTitle';
import Head from 'next/head';
import ArchiveView from './components/ArchiveView';

export default function History() {
  const username = useRouteUsername();

  return (
    <>
      <Head>
        <title>{pageTitle('History', username || undefined)}</title>
      </Head>
      {username === null ? (
        <main
          className='flex-1'
          aria-busy='true'
        />
      ) : !username ? (
        <main className='page-surface flex flex-1 flex-col items-center justify-center gap-6 px-3'>
          <h1 className='text-3xl font-bold tracking-tight'>Game History</h1>
          <UsernameSearch
            selectedUsername=''
            compact={false}
          />
        </main>
      ) : (
        <ArchiveView
          key={username}
          username={username}
        />
      )}
    </>
  );
}
