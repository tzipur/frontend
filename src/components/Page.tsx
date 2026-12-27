import type { ReactNode } from 'react';
import PageTitle from './PageTitle';

interface Props {
  /** Shown in the top bar, and the page's h1 for screen readers. */
  title: string;
  /** After the title in the bar, such as "2/5". */
  count?: string;
  children: ReactNode;
}

/** A screen under the top bar (PROF 2.1): its title goes to the bar, and the body scrolls. */
export default function Page({ title, count, children }: Props) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
      <PageTitle count={count}>{title}</PageTitle>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col gap-4 px-4 pb-10 pt-2">{children}</div>
    </main>
  );
}
