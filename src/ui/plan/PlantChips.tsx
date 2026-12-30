import { getSpecies } from '../../model/plants';
import type { PlantInstance } from '../../model/types';
import { useStore } from '../../state/store';

/**
 * What you can do to the plant you have just selected, without going anywhere
 * for it. Duplicating was already here twice — on the right-click menu and on
 * ⌘D — but both are things you have to know about, and planting is done in
 * threes and fives.
 *
 * These never move. They were briefly made to step aside when the readout came
 * up, which meant they fled the cursor that was reaching for them: moving
 * towards a button leaves the canvas, which clears the readout, which sent the
 * buttons back where they came from. The readout gets out of their way instead —
 * see `.canvas-readout.aloft`.
 */
export function PlantChips({ plant }: { plant: PlantInstance }) {
  const removePlant = useStore((s) => s.removePlant);
  const duplicatePlant = useStore((s) => s.duplicatePlant);
  const { common } = getSpecies(plant.speciesId);
  return (
    <div className="plant-chips">
      <button onClick={() => removePlant(plant.id)} title={`Remove ${common}`}>
        Remove {common}
      </button>
      <button
        onClick={() => duplicatePlant(plant.id)}
        title="Plant another of the same, just off this one (⌘D)"
      >
        Duplicate
      </button>
    </div>
  );
}
