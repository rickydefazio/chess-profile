import type { WinStreakDetails } from '@/types';
import { WIN_STREAK_DAYS } from '@/types';
import formatGameTypes from '@/utils/formatGameTypes';
import { DateTime } from 'luxon';

interface WinStreakProps {
  data: WinStreakDetails;
}

export default function WinStreak({ data }: WinStreakProps) {
  const { current, since, mode } = data;
  let dateTime;
  let formattedDate;
  let formattedTime;
  if (since) {
    dateTime = DateTime.fromSeconds(since).setZone('local');
    formattedDate = dateTime.toFormat('MMMM d, yyyy');
    formattedTime = dateTime.toFormat('h:mm a');
  }

  return (
    <>
      <p className='pb-2 text-center text-accent'>
        Consecutive rated {formatGameTypes(mode)} wins in the last{' '}
        {WIN_STREAK_DAYS} days.
      </p>
      <p className='text-center'>
        <strong>Games:</strong> <span className='text-primary'>{current}</span>
      </p>
      {since && (
        <p className='text-center'>
          <strong>Since:</strong>{' '}
          <span className='text-primary'>{`${formattedDate} at ${formattedTime}`}</span>
        </p>
      )}
    </>
  );
}
