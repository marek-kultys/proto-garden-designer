import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { clamp } from '../../model/numbers';

export const HEIGHTS = [170, 300, 470];
const NARROW_HEIGHTS = [110, 190, 300];
const SIZE_LABELS = ['Compact', 'Normal', 'Tall'];

/**
 * How the plan and the view below it share the height available.
 *
 * The presets are quick and discoverable; the divider between the two is what
 * you reach for when neither preset is what this particular garden needs — a
 * long shallow plot wants the plan short and the elevation deep, a square one
 * the other way about.
 *
 * Both are kept in pixels rather than a fraction, because the thing being
 * chosen is how much room the drawing gets, not a ratio.
 */
const MIN_STRIP = 90;
/** The plan must keep at least this much, or there is nothing to arrange on. */
const MIN_PLAN = 150;

function nearestLabel(height: number, presets: number[]): string {
  let best = 0;
  for (let i = 1; i < presets.length; i += 1) {
    if (Math.abs(presets[i] - height) < Math.abs(presets[best] - height)) best = i;
  }
  return SIZE_LABELS[best];
}

/** How tall the lower view is, and the two ways of changing that. */
export function useStripHeight(wrapRef: RefObject<HTMLElement | null>) {
  const [heightIndex, setHeightIndex] = useState(1);
  /** Null until the divider has been dragged; a preset is in charge until then. */
  const [dragged, setDragged] = useState<number | null>(null);
  const resize = useRef<{ startY: number; startHeight: number } | null>(null);

  // A phone has a third of the vertical room, so the same three steps are
  // offered at a smaller scale rather than the control being taken away.
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches;
  const heights = narrow ? NARROW_HEIGHTS : HEIGHTS;
  const stripHeight = dragged ?? heights[heightIndex];

  /** How tall the strip may become without squeezing the plan out of existence. */
  const maxStrip = (): number => {
    const stage = wrapRef.current?.parentElement;
    const available = stage?.getBoundingClientRect().height ?? 0;
    return Math.max(MIN_STRIP, available - MIN_PLAN);
  };

  const onResizeStart = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    resize.current = { startY: e.clientY, startHeight: stripHeight };
  };

  const onResizeMove = (e: PointerEvent<HTMLDivElement>) => {
    const from = resize.current;
    if (!from) return;
    // Dragging the divider up makes the view below it taller, which is the way
    // round that matches what your hand is doing to the boundary.
    const next = from.startHeight - (e.clientY - from.startY);
    setDragged(clamp(next, MIN_STRIP, maxStrip()));
  };

  const onResizeEnd = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture(e.pointerId);
    resize.current = null;
  };

  const nextPreset = () => {
    setHeightIndex((heightIndex + 1) % heights.length);
    // A preset takes charge again, overriding whatever was dragged.
    setDragged(null);
  };

  return {
    height: stripHeight,
    label: nearestLabel(stripHeight, heights),
    nextPreset,
    divider: {
      onPointerDown: onResizeStart,
      onPointerMove: onResizeMove,
      onPointerUp: onResizeEnd,
      onPointerCancel: onResizeEnd,
      onDoubleClick: () => setDragged(null),
    },
  };
}
