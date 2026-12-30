import { plantAge, sizeAt } from '../../model/growth';
import { cornerAt, plantAt, structureAt } from '../../model/hits';
import { getSpecies } from '../../model/plants';
import { shadeBandLabel, type ShadeGrid } from '../../model/shade';
import { describeStructure } from '../../model/structures';
import type { Vec2 } from '../../model/types';
import { sampleShade } from '../../render/overlay';
import type { AppState } from '../../state/store';

/** Only the selected structure's corners count, because only those are drawn. */
export function selectedCornerAt(state: AppState, p: Vec2, scale: number): number | null {
  const structure = state.structures.find((x) => x.id === state.selectedStructureId);
  return structure === undefined ? null : cornerAt(structure, p, scale);
}

/** What the plan says about whatever is under the cursor, if there is anything. */
export function readoutAt(
  state: AppState,
  shadeGrid: ShadeGrid | null,
  p: Vec2,
  scale: number,
): string | null {
  if (selectedCornerAt(state, p, scale) !== null) return 'Drag this corner to reshape';

  const plant = plantAt(state.plants, state.time.year, p, scale);
  if (plant !== undefined) {
    const species = getSpecies(plant.speciesId);
    const size = sizeAt(species, plantAge(plant.plantedAge, state.time.year));
    return `${species.common} · ${size.height.toFixed(1)} m tall, ${size.spread.toFixed(1)} m across`;
  }
  const structure = structureAt(state.structures, p, scale);
  if (structure !== undefined) return describeStructure(structure);

  const hours = shadeGrid === null ? null : sampleShade(shadeGrid, p.x, p.y);
  if (shadeGrid === null || hours === null) return null;
  return `${hours.toFixed(1)} h of direct sun here today — ${shadeBandLabel(hours, shadeGrid.thresholds)}`;
}
