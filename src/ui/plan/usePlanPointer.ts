import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { plantAt } from '../../model/hits';
import type { ShadeGrid } from '../../model/shade';
import type { Vec2 } from '../../model/types';
import { PLAN_EDGE_INSET } from '../../render/constants';
import { keepInView, toPlot, type Viewport } from '../../render/viewport';
import { isDrawingTool, type AppState } from '../../state/store';
import { carry, grabAt, type DragMode } from './drag';
import { useLongPress } from './useLongPress';
import { useReadout } from './useReadout';

type CanvasPointer = PointerEvent<HTMLCanvasElement>;

interface MenuControl {
  open: (clientX: number, clientY: number, id: string) => void;
  close: () => void;
}

/** Everything a mouse or a finger does on the plan. */
export function usePlanPointer(
  state: AppState,
  viewport: Viewport,
  shadeGrid: ShadeGrid | null,
  menu: MenuControl,
) {
  const drag = useRef<DragMode>({ kind: 'none' });
  const press = useLongPress();
  const { scale } = viewport;
  const { hover, lookAt, lookAway } = useReadout(state, shadeGrid, scale);

  /*
   * Where on the plot a pointer is, in metres.
   *
   * Reads the canvas off the event rather than out of a ref: every caller is a
   * handler on the canvas itself, so `currentTarget` is that canvas and the type
   * says so. There is no absent case to handle, rather than one handled by
   * asserting it cannot happen.
   */
  const localPoint = (e: MouseEvent<HTMLCanvasElement>): Vec2 => {
    const rect = e.currentTarget.getBoundingClientRect();
    return toPlot(viewport, e.clientX - rect.left, e.clientY - rect.top);
  };

  const onPointerDown = (e: CanvasPointer) => {
    // Only the main button draws and drags. The other one opens the menu, and
    // so does Ctrl with the main one, which is how a Mac spells a right-click.
    if (e.button !== 0 || e.ctrlKey) return;
    const p = localPoint(e);
    menu.close();

    if (isDrawingTool(state.tool)) {
      state.pushDraftPoint(p);
      // An oval is two opposite corners and nothing else, so the second click
      // has said everything there is to say. Waiting for an Enter that could
      // add nothing would be asking for a keystroke to confirm a decision
      // already made.
      if (state.tool === 'draw-oval-bed' && state.draft.length >= 1) state.commitDraft();
      return;
    }

    const grabbed = grabAt(state, p, scale);
    if (grabbed.kind === 'none') state.select(null);
    if (grabbed.kind === 'plant') state.select(grabbed.id);
    if (grabbed.kind === 'structure') state.selectStructure(grabbed.id);
    if (grabbed.kind === 'none') return;

    drag.current = grabbed;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (grabbed.kind === 'plant' && e.pointerType !== 'mouse') {
      const { clientX, clientY } = e;
      press.begin(clientX, clientY, () => menu.open(clientX, clientY, grabbed.id));
    }
  };

  const onPointerMove = (e: CanvasPointer) => {
    const p = localPoint(e);
    press.moved(e.clientX, e.clientY);

    if (isDrawingTool(state.tool)) {
      state.setDraftCursor(p);
      return;
    }
    if (drag.current.kind !== 'none') {
      const size = e.currentTarget.getBoundingClientRect();
      drag.current = carry(state, drag.current, p, (to) =>
        keepInView(viewport, size, PLAN_EDGE_INSET, to),
      );
      return;
    }
    lookAt(e.currentTarget, e.clientY, p);
  };

  const endDrag = (e: CanvasPointer) => {
    press.cancel();
    if (drag.current.kind === 'none') return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    drag.current = { kind: 'none' };
  };

  const onContextMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const plant = plantAt(state.plants, state.time.year, localPoint(e), scale);
    if (plant === undefined) {
      menu.close();
      return;
    }
    state.select(plant.id);
    menu.open(e.clientX, e.clientY, plant.id);
  };

  return {
    hover,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onPointerLeave: lookAway,
      onDoubleClick: () => {
        if (isDrawingTool(state.tool)) state.commitDraft();
      },
      onContextMenu,
    },
  };
}
