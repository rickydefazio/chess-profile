import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import type { RecordStats, Stats } from '@/types';
import formatGameTypes from '@/utils/formatGameTypes';
import isGameType from '@/utils/isGameType';

const emptyMessages = {
  rating: 'Do you even play chess?! ♟️',
  win: 'Keep trying! You got this! 💪🏻',
  draw: 'Draw? Never... 🙅🏻‍♂️',
  loss: "Okay... Now I'm impressed. 🤯"
};

type StatTableProps =
  | { metric: 'rating'; data: Stats }
  | { metric: 'win' | 'draw' | 'loss'; data: RecordStats };

export default function StatTable(props: StatTableProps) {
  const rows = Object.keys(props.data)
    .filter(isGameType)
    .flatMap(mode => {
      const value =
        props.metric === 'rating'
          ? props.data[mode]?.last.rating
          : props.data[mode]?.record[props.metric];
      return value ? [{ mode, value }] : [];
    });

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className='text-center text-base text-secondary'>
            Type
          </TableHead>
          <TableHead className='text-center text-base text-secondary'>
            {props.metric === 'rating' ? 'Rating' : 'Games'}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length ? (
          rows.map(({ mode, value }) => (
            <TableRow key={mode} className='even:bg-muted/50'>
              <TableCell>{formatGameTypes(mode)}</TableCell>
              <TableCell className='text-primary'>{value}</TableCell>
            </TableRow>
          ))
        ) : (
          <TableRow>
            <TableCell colSpan={2} className='whitespace-normal'>
              {emptyMessages[props.metric]}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
