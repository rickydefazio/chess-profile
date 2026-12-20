import type usePlayerSelection from '../hooks/usePlayerSelection';

export default function PlayerEditor({
  editor
}: {
  editor: ReturnType<typeof usePlayerSelection>;
}) {
  const {
    side,
    input,
    draft,
    changeDraft,
    busy,
    problem,
    canCancel,
    hasOther,
    cancel,
    choose
  } = editor;
  const label = side === 'opponent' ? 'Opponent' : 'First Player';

  return (
    <form
      role='search'
      className='order-last col-span-2 min-w-0 border-t pt-3 sm:order-none sm:col-span-1 sm:border-0 sm:pt-0'
      onSubmit={e => {
        e.preventDefault();
        void choose(draft);
      }}
      onKeyDown={e => {
        if (e.key === 'Escape') cancel();
      }}
    >
      <label
        htmlFor='player-search'
        className='text-[13px] font-semibold'
      >
        {label}
      </label>
      <div className='focus-within:outline-ring mt-1 flex items-center gap-1 rounded-xl border bg-[#21232f] p-1 focus-within:outline-2'>
        <input
          id='player-search'
          ref={input}
          value={draft}
          readOnly={busy}
          onChange={e => changeDraft(e.target.value)}
          aria-label={label + ' Chess.com Username'}
          placeholder='Chess.com Username'
          autoCapitalize='none'
          autoComplete='off'
          spellCheck={false}
          className='h-9 min-w-0 flex-1 pl-1.5 text-base outline-none placeholder:text-[13px] placeholder:text-[#c0c0ce] sm:text-sm'
        />
        <button
          type='submit'
          disabled={busy}
          className='bg-primary text-primary-foreground min-h-9 rounded-lg px-2.5 text-[13px] font-semibold hover:brightness-110 disabled:opacity-70'
        >
          {busy ? 'Loading…' : hasOther ? 'Compare' : 'Select'}
        </button>
      </div>
      {problem && (
        <p
          role='alert'
          className='mt-2 text-xs text-[#ffb1b3]'
        >
          {problem}
        </p>
      )}
      {canCancel && (
        <button
          type='button'
          className='hover:text-primary ml-auto block min-h-9 text-xs font-semibold'
          onClick={cancel}
        >
          Cancel
        </button>
      )}
    </form>
  );
}
