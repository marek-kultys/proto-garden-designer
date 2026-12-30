import { useRef } from 'react';
import { useStore } from '../state/store';
import { ElevationStrip } from './ElevationStrip';
import { PanoramaView } from './PanoramaView';
import { DrawingBoundary } from './DrawingBoundary';
import { useElementSize } from './useElementSize';
import { SliceDepth } from './stage/SliceDepth';
import { StageTabs } from './stage/StageTabs';
import { HEIGHTS, useStripHeight } from './stage/useStripHeight';

const LEAST = { width: 260, height: 90 };
const INITIAL = { width: 800, height: HEIGHTS[1] };

/**
 * The strip under the plan, and the two ways of looking at a design from
 * inside it.
 *
 * Elevation is the measured drawing: orthographic, to scale, good for checking
 * heights against each other. The 360° view is the opposite — perspective from
 * one eye point, no use for measuring, but the only view that answers what it
 * will feel like to stand there. They earn their places for different reasons,
 * so they share the panel rather than one replacing the other.
 */
export function StageBottom() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(wrapRef, LEAST, INITIAL);
  const stageView = useStore((s) => s.stageView);
  const { height, label, nextPreset, divider } = useStripHeight(wrapRef);

  return (
    <div className="elevation-wrap" ref={wrapRef} style={{ flex: `0 0 ${height}px` }}>
      <div
        className="stage-resize"
        {...divider}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Drag to resize the plan and the view below it"
        title="Drag to resize — double-click to reset"
      />

      {/* Keyed, or React would reuse one boundary instance across the two
          branches and show a fault from the view you just left. */}
      {stageView === 'elevation' ? (
        <DrawingBoundary key="elevation" view="The elevation">
          <ElevationStrip width={size.width} height={size.height} />
        </DrawingBoundary>
      ) : (
        <DrawingBoundary key="panorama" view="The 360° view">
          <PanoramaView width={size.width} height={size.height} />
        </DrawingBoundary>
      )}

      <StageTabs />

      <button
        className="elevation-size"
        onClick={nextPreset}
        title="Step through preset heights, or drag the divider above"
      >
        {label} ↕
      </button>

      {/* Only over the elevation: the 360° view has no slice to widen. */}
      {stageView === 'elevation' && <SliceDepth />}
    </div>
  );
}
