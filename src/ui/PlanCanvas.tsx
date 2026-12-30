import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { polygonBounds } from '../model/geometry';
import type { Vec2 } from '../model/types';
import { drawPlan } from '../render/drawPlan';
import { fitViewport, toPlot, type Viewport } from '../render/viewport';
import { isDrawingTool, useStore } from '../state/store';
import { PlantChips } from './plan/PlantChips';
import { PlantMenu, type MenuAt } from './plan/PlantMenu';
import { ShadeLegend } from './plan/ShadeLegend';
import { usePlanKeys } from './plan/usePlanKeys';
import { usePlanPointer } from './plan/usePlanPointer';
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

/**
 * The plan, and what is laid over it.
 *
 * What is where: deciding what a point is on is `model/hits.ts`, where it can be
 * tested; what a press, a drag and a hover do is `plan/usePlanPointer.ts`; the
 * keyboard, the sun map, the menu, the chips and the legend each have a file in
 * `plan/`. What is left here is the canvas and keeping it drawn.
 */
export const PlanCanvas = forwardRef<PlanApi>(function PlanCanvas(_props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(wrapRef, LEAST, INITIAL);
  const [menu, setMenu] = useState<MenuAt | null>(null);

  const state = useStore();
  const { light, calendarYear } = useSun();

  const viewport: Viewport = useMemo(() => {
    const bounds = polygonBounds(state.plot.length >= 3 ? state.plot : NO_PLOT);
    return fitViewport(bounds, size.width, size.height, 64);
  }, [state.plot, size]);

  useImperativeHandle(
    ref,
    (): PlanApi => ({
      fromClient(clientX, clientY) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return null;
        const outside =
          clientX < rect.left ||
          clientX > rect.right ||
          clientY < rect.top ||
          clientY > rect.bottom;
        return outside ? null : toPlot(viewport, clientX - rect.left, clientY - rect.top);
      },
    }),
    [viewport],
  );

  const shadeGrid = useShadeGrid(state, calendarYear);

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
  }, [state, viewport, size, light, calendarYear, shadeGrid]);

  const openMenu = useCallback((clientX: number, clientY: number, id: string) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMenu({ x: clientX - rect.left, y: clientY - rect.top, id });
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);

  const { hover, handlers } = usePlanPointer(state, viewport, shadeGrid, {
    open: openMenu,
    close: closeMenu,
  });
  usePlanKeys(state, menu !== null, closeMenu);

  const drawing = isDrawingTool(state.tool);
  const selected = state.plants.find((p) => p.id === state.selectedId);

  return (
    <div className="plan-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={`plan-canvas ${drawing ? 'drawing' : ''}`}
        style={{ width: size.width, height: size.height }}
        {...handlers}
      />

      {menu && <PlantMenu menu={menu} onClose={closeMenu} />}

      {drawing && (
        <div className="canvas-hint">
          Click to place corners · <b>Enter</b> or double-click to close · <b>Esc</b> to cancel
        </div>
      )}

      {hover && !drawing && (
        <div className={`canvas-readout ${hover.aloft ? 'aloft' : ''}`}>{hover.text}</div>
      )}

      {selected && <PlantChips plant={selected} />}

      {state.showOverlay && shadeGrid && <ShadeLegend grid={shadeGrid} />}
    </div>
  );
});
