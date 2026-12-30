import type { ShadeGrid } from '../../model/shade';
import { isDrawingTool, type AppState } from '../../state/store';
import { PlantChips } from './PlantChips';
import { ShadeLegend } from './ShadeLegend';

/** What is written over the plan: the hint, the readout, the chips, the legend. */
export function PlanOverlays({
  state,
  hover,
  shadeGrid,
}: {
  state: AppState;
  hover: { text: string; aloft: boolean } | null;
  shadeGrid: ShadeGrid | null;
}) {
  const drawing = isDrawingTool(state.tool);
  const selected = state.plants.find((p) => p.id === state.selectedId);
  return (
    <>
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
    </>
  );
}
