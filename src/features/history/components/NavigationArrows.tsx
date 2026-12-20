import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function NavigationArrows({
  label,
  previous,
  next
}: {
  label: string;
  previous?: () => void;
  next?: () => void;
}) {
  const style =
    'grid size-8.5 place-items-center rounded-lg enabled:hover:bg-white/5 disabled:opacity-30';

  return (
    <>
      <button
        className={style}
        disabled={!previous}
        onClick={previous}
        aria-label={'Previous ' + label}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className={style}
        disabled={!next}
        onClick={next}
        aria-label={'Next ' + label}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );
}
