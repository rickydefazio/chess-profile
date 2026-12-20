import ModeSelector from '@/components/ModeSelector';
import { CalendarDays, ChevronDown, Search } from 'lucide-react';
import type { Ref } from 'react';
import type { Filters } from '../filters';
import { labels, outcomes } from '../summary';

export default function ArchiveFilters({
  filters,
  changeMode,
  update,
  dateLabel,
  open,
  toggleCalendar,
  jump
}: {
  filters: Filters;
  changeMode: (mode: Filters['mode']) => void;
  update: (changes: Partial<Omit<Filters, 'mode'>>) => void;
  dateLabel: string;
  open: boolean;
  toggleCalendar: () => void;
  jump: Ref<HTMLButtonElement>;
}) {
  const { mode, term, color, result } = filters;

  return (
    <div className='my-3 flex flex-col justify-between gap-2 sm:my-4 md:flex-row md:items-center'>
      <ModeSelector
        compact
        aria-label='Game Format'
        value={mode}
        onValueChange={changeMode}
      />
      <div className='grid grid-cols-2 gap-2 md:flex md:flex-1 md:justify-end'>
        <button
          ref={jump}
          className='bg-panel flex h-10.5 w-full items-center justify-center gap-2 rounded-xl border px-1 text-xs sm:px-3 sm:text-sm md:hidden'
          aria-expanded={open}
          aria-controls='dates'
          onClick={toggleCalendar}
        >
          <CalendarDays
            size={16}
            className='max-[379px]:hidden'
          />
          {dateLabel}
          <ChevronDown
            size={16}
            className={open ? 'rotate-180' : ''}
          />
        </button>
        <label className='bg-panel focus-within:outline-ring flex h-10.5 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/15 px-2 focus-within:outline-2 md:max-w-42 lg:max-w-50 lg:px-3'>
          <Search className='size-4 shrink-0 text-[#c0c0ce]' />
          <input
            aria-label='Find Opponent'
            type='search'
            placeholder='Opponent'
            autoComplete='off'
            value={term}
            onChange={e => update({ term: e.target.value })}
            className='h-full w-full min-w-0 text-base outline-none placeholder:text-[#c0c0ce] max-sm:placeholder:text-[13px] sm:text-sm'
          />
        </label>
        <label className='relative flex items-center'>
          <select
            aria-label='Color'
            className='bg-panel focus-visible:outline-ring h-10.5 w-full cursor-pointer appearance-none rounded-xl border border-white/15 pr-8 pl-3 font-medium focus-visible:outline-2'
            value={color}
            onChange={e =>
              update({ color: e.target.value as Filters['color'] })
            }
          >
            <option value='all'>All Colors</option>
            <option value='white'>White</option>
            <option value='black'>Black</option>
          </select>
          <ChevronDown className='pointer-events-none absolute right-2.5 size-4' />
        </label>
        <label className='relative flex items-center'>
          <select
            aria-label='Result'
            className='bg-panel focus-visible:outline-ring h-10.5 w-full cursor-pointer appearance-none rounded-xl border border-white/15 pr-8 pl-3 font-medium focus-visible:outline-2'
            value={result}
            onChange={e =>
              update({ result: e.target.value as Filters['result'] })
            }
          >
            <option value='all'>All Results</option>
            {outcomes.map(value => (
              <option
                key={value}
                value={value}
              >
                {labels[value]}
              </option>
            ))}
          </select>
          <ChevronDown className='pointer-events-none absolute right-2.5 size-4' />
        </label>
      </div>
    </div>
  );
}
