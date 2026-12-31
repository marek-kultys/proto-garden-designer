import type { ShadeGrid } from '../../model/shade';
import { BAND_SWATCHES } from '../../render/overlay';

export function ShadeLegend({ grid }: { grid: ShadeGrid }) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const h = (v: number) => (v >= 1 ? `${v.toFixed(v % 1 ? 1 : 0)} h` : `${Math.round(v * 60)} min`);
  const { fullSun, partial } = grid.thresholds;

  return (
    <div className="legend">
      <div className="legend-title">Direct sun on this day</div>
      <div className="legend-row">
        <span className="swatch" style={{ background: BAND_SWATCHES.fullSun }} />
        <span>Full sun · {h(fullSun)}+</span>
        <b>{pct(grid.bands.fullSun)}</b>
      </div>
      <div className="legend-row">
        <span className="swatch" style={{ background: BAND_SWATCHES.partial }} />
        <span>
          Partial · {h(partial)}–{h(fullSun)}
        </span>
        <b>{pct(grid.bands.partial)}</b>
      </div>
      <div className="legend-row">
        <span className="swatch" style={{ background: BAND_SWATCHES.shade }} />
        <span>Shade · under {h(partial)}</span>
        <b>{pct(grid.bands.shade)}</b>
      </div>
      <div className="legend-foot">
        {grid.maxHours.toFixed(1)} h of daylight
        {fullSun < 5.99 && ' — thresholds scaled to the short day'}
      </div>
    </div>
  );
}
