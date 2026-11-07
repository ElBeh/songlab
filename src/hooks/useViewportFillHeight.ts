import { useEffect, useState } from 'react';

/**
 * Height from an element's top edge down to the bottom of the viewport, for
 * sticky panels on a page that scrolls as a whole: smaller while content above
 * (e.g. the header) is visible, the full viewport height once it is scrolled away.
 */
export function useViewportFillHeight(ref: React.RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(() => window.innerHeight);

  useEffect(() => {
    const update = () => {
      const top = ref.current?.getBoundingClientRect().top ?? 0;
      setHeight(Math.round(window.innerHeight - Math.max(0, top)));
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [ref]);

  return height;
}