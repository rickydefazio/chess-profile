import React from 'react';
import type { Stats } from '@/types';
import formatGameTypes from '@/utils/formatGameTypes';
import isGameType from '@/utils/isGameType';

interface RatingsProps {
  data: Stats;
}

export default function Ratings({ data }: RatingsProps) {
  function renderRatings(data: Stats) {
    if (
      !data.chess_blitz?.last.rating &&
      !data.chess_rapid?.last.rating &&
      !data.chess_bullet?.last.rating
    )
      return (
        <tr className='text-center'>
          <td colSpan={2}>Do you even play chess?! ♟️</td>
        </tr>
      );

    return Object.entries(data)
      .filter(([key]) => isGameType(key) && data[key]?.last?.rating)
      .map(([key, value]) => (
        <tr className='text-center' key={key}>
          <td>{formatGameTypes(key)}</td>
          <td>
            <span className='text-primary'>{value.last.rating}</span>
          </td>
        </tr>
      ));
  }

  return (
    <>
      <p className='pb-2 text-center text-accent'>
        Your <strong>current rating</strong> for the selected game mode.
        The time period does not affect this rating.
      </p>
      <div className='overflow-x-auto'>
        <table className='table-zebra table w-full'>
          <thead>
            <tr className='text-center text-secondary'>
              <th className='text-base'>Type</th>
              <th className='text-base'>Rating</th>
            </tr>
          </thead>
          <tbody>{renderRatings(data)}</tbody>
        </table>
      </div>
    </>
  );
}
