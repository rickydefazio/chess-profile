import Head from 'next/head';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { pageTitle } from '@/utils/pageTitle';

interface SectionPlaceholderProps {
  title: string;
  description: string;
}

export default function SectionPlaceholder({
  title,
  description
}: SectionPlaceholderProps) {
  return (
    <>
      <Head>
        <title>{pageTitle(title)}</title>
      </Head>
      <main className='page-surface grid flex-1 place-items-center px-4 py-[50px]'>
        <Card className='w-full max-w-md gap-3 rounded-2xl px-6 py-10 text-center shadow-xl'>
          <CardTitle className='text-3xl font-bold'>
            <h1>{title}</h1>
          </CardTitle>
          <CardDescription className='text-base text-foreground/80'>
            {description}
          </CardDescription>
        </Card>
      </main>
    </>
  );
}
