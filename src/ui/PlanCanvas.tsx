import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { polygonBounds } from '../model/geometry';
import type { Vec2 } from '../model/types';
import { fitViewport, toPlot, type Viewport } from '../render/viewport';
import { isDrawingTool, useStore } from '../state/store';
import { PlanOverlays } from './plan/PlanOverlays';
import { PlantMenu } from './plan/PlantMenu';
import { usePlanDrawing } from './plan/usePlanDrawing';
import { usePlanKeys } from './plan/usePlanKeys';
import { usePlanPointer } from './plan/usePlanPointer';
import { usePlantMenu } from './plan/usePlantMenu';
import { useShadeGrid } from './plan/useShadeGrid';
import { useElementSize } from './useElementSize';
import { useSun } from './useSun';

export interface PlanApi {
  /** Convert a page coordinate to plot metres, or null if outside the canvas. */
  fromClient: (clientX: number, clientY: number) => Vec2 | null;
}

const LEAST = { width: 260, height: 110 };
const INITIAL = { width: 800, height: 480 };
/** What the plan is fitted to before there is a plot to fit it to. */
const NO_PLOT = [{ x: 0, y: 0 }, { x: 12, y: 9 }];

function contains(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/**
 * The plan, and what is laid over it.
 *
 * What is where: deciding what a point is on is `model/hits.ts`, where it can be
 * tested; what a press, a drag and a hover do is `plan/usePlanPointer.ts`; the
 * drawing, the keyboard, the sun map, the menu, the chips and the legend each
 * have a file in `plan/`. What is left here is putting them together.
 */
export const PlanCanvas = forwardRef<PlanApi>(function PlanCanvas(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(wrapRef, LEAST, INITIAL);

  const state = useStore();
  const sun = useSun();

  const viewport: Viewport = useMemo(() => {
    const bounds = polygonBounds(state.plot.length >= 3 ? state.plot : NO_PLOT);
    return fitViewport(bounds, size.width, size.height, 64);
  }, [state.plot, size]);

  useImperativeHandle(
    ref,
    (): PlanApi => ({
      fromClient: (clientX, clientY) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect || !contains(rect, clientX, clientY)) return null;
        return toPlot(viewport, clientX - rect.left, clientY - rect.top);
      },
    }),
    [viewport],
  );

  const shadeGrid = useShadeGrid(state, sun.calendarYear);
  usePlanDrawing(canvasRef, state, viewport, size, sun, shadeGrid);
  const menu = usePlantMenu(wrapRef);
  const { hover, handlers } = usePlanPointer(state, viewport, shadeGrid, menu);
  usePlanKeys(state, menu.at !== null, menu.close);

  return (
    <div className="plan-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={`plan-canvas ${isDrawingTool(state.tool) ? 'drawing' : ''}`}
        style={{ width: size.width, height: size.height }}
        {...handlers}
      />

      {menu.at && <PlantMenu menu={menu.at} onClose={menu.close} />}
      <PlanOverlays state={state} hover={hover} shadeGrid={shadeGrid} />
    </div>
  );
});
