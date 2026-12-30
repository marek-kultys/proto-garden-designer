import { useLayoutEffect, useState, type RefObject } from 'react';

interface Size {
  width: number;
  height: number;
}

/** How big an element is, kept current, and never less than a drawing needs. */
export function useElementSize(
  ref: RefObject<HTMLElement | null>,
  least: Size,
  initial: Size,
): Size {
  const [size, setSize] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({
        width: Math.max(least.width, r.width),
        height: Math.max(least.height, r.height),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, least.width, least.height]);
  return size;
}
