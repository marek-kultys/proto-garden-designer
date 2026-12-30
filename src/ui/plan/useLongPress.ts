import { useCallback, useRef } from 'react';

/** Long press, in milliseconds, and how far a finger may stray during one. */
const PRESS_MS = 480;
const PRESS_SLOP = 8;

/**
 * Long press stands in for right-click on a touchscreen, where there is no
 * second button to press.
 */
export function useLongPress() {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);

  const cancel = useCallback(() => {
    if (press.current) {
      window.clearTimeout(press.current.timer);
      press.current = null;
    }
  }, []);

  const begin = (x: number, y: number, then: () => void) => {
    press.current = { x, y, timer: window.setTimeout(then, PRESS_MS) };
  };

  /** Any real movement means this is a drag, not a press-and-hold. */
  const moved = (x: number, y: number) => {
    const from = press.current;
    if (from && Math.hypot(x - from.x, y - from.y) > PRESS_SLOP) cancel();
  };

  return { begin, moved, cancel };
}
