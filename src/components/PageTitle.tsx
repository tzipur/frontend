import { useContext, useLayoutEffect } from 'react';
import { TopBarTitleContext } from '../layouts/shell';
import { useHeadingFocus } from '../pages/Register/hooks/useHeadingFocus';

/**
 * A page's title (PROF 2.3): shown in the top bar, and the page's own heading
 * for screen readers, which gets focus when the page opens. The bar's copy is
 * hidden from them, so the title is read once.
 */
export default function PageTitle({ children, count }: { children: string; count?: string }) {
  const setTitle = useContext(TopBarTitleContext);
  const heading = useHeadingFocus();
  useLayoutEffect(() => {
    setTitle({ text: children, count });
    return () => setTitle(null);
  }, [children, count, setTitle]);
  return (
    <h1 ref={heading} tabIndex={-1} className="sr-only">
      {count ? `${children} ${count}` : children}
    </h1>
  );
}
