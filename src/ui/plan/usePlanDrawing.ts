import { useEffect, type RefObject } from 'react';
import type { ShadeGrid } from '../../model/shade';
import { drawPlan } from '../../render/drawPlan';
import type { Viewport } from '../../render/viewport';
import { isDrawingTool, type AppState } from '../../state/store';
import type { useSun } from '../useSun';

/** Keeps the plan's canvas drawn: again whenever anything in it changes. */
export function usePlanDrawing(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  state: AppState,
  viewport: Viewport,
  size: { width: number; height: number },
  { light, calendarYear }: Pick<ReturnType<typeof useSun>, 'light' | 'calendarYear'>,
  shadeGrid: ShadeGrid | null,
): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawPlan(ctx, size.width, size.height, viewport, { ...state, calendarYear, light }, {
      showShadows: state.showShadows,
      showGrid: state.showGrid,
      // The two viewpoints compete for attention, so each is shown only while
      // the drawing it drives is the one on screen.
      showSightLine: state.stageView === 'elevation',
      showObserver: state.stageView === 'panorama',
      renderedFov: state.renderedFov,
      shadeGrid,
      draftPolygon: isDrawingTool(state.tool) ? state.draft : null,
      draftCursor: state.draftCursor,
    });
  }, [canvasRef, state, viewport, size, light, calendarYear, shadeGrid]);
}
