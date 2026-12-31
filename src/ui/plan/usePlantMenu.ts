import { useCallback, useState, type RefObject } from 'react';
import type { MenuAt } from './PlantMenu';

/** Whether the plant menu is open, for which plant, and where on the plan. */
export function usePlantMenu(wrapRef: RefObject<HTMLElement | null>) {
  const [at, setAt] = useState<MenuAt | null>(null);
  const open = useCallback(
    (clientX: number, clientY: number, id: string) => {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (!rect) return;
      setAt({ x: clientX - rect.left, y: clientY - rect.top, id });
    },
    [wrapRef],
  );
  const close = useCallback(() => setAt(null), []);
  return { at, open, close };
}
