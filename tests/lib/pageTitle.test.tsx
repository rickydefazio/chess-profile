import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import SectionPlaceholder from '@/components/SectionPlaceholder';
import { pageTitle } from '@/lib/pageTitle';

vi.mock('next/head', () => ({
  default: ({ children }: { children: ReactNode }) => children
}));

test('pageTitle formats default, section-only, and subject-scoped titles', () => {
  expect(pageTitle()).toBe('Chess Profile');
  expect(pageTitle('')).toBe('Chess Profile');
  expect(pageTitle('History')).toBe('History | Chess Profile');
  expect(pageTitle('History', '')).toBe('History | Chess Profile');
  expect(pageTitle('History', 'rdefazio')).toBe(
    'rdefazio · History | Chess Profile'
  );
  expect(pageTitle('Overview', 'rdefazio')).toBe(
    'rdefazio · Overview | Chess Profile'
  );
  expect(pageTitle('Compare', 'rdefazio vs hikaru')).toBe(
    'rdefazio vs hikaru · Compare | Chess Profile'
  );
  expect(pageTitle('  History  ', '  rdefazio  ')).toBe(
    'rdefazio · History | Chess Profile'
  );
});

test('SectionPlaceholder uses the shared page title format', () => {
  render(
    <SectionPlaceholder
      title='Practice'
      description='Coming soon.'
    />
  );
  expect(document.title).toBe('Practice | Chess Profile');
});
