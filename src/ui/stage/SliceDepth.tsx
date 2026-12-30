import { SLICE_DEPTH_RANGE } from '../../render/constants';
import { useStore } from '../../state/store';

/** How much of the garden either side of the sight line the elevation takes in. */
export function SliceDepth() {
  const sliceDepth = useStore((s) => s.sliceDepth);
  const setSliceDepth = useStore((s) => s.setSliceDepth);
  return (
    <div className="slice-depth">
      <label htmlFor="slice-depth">Slice</label>
      <input
        id="slice-depth"
        type="range"
        min={SLICE_DEPTH_RANGE.min}
        max={SLICE_DEPTH_RANGE.max}
        step={SLICE_DEPTH_RANGE.step}
        value={sliceDepth}
        onChange={(e) => setSliceDepth(Number(e.target.value))}
        title="How deep a slice of the garden this view shows"
      />
      <output htmlFor="slice-depth">{sliceDepth.toFixed(1)} m</output>
    </div>
  );
}
