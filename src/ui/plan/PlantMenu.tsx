import { getSpecies } from '../../model/plants';
import { useStore } from '../../state/store';

/** Which plant the menu is for, and where on the plan it was asked for. */
export interface MenuAt {
  x: number;
  y: number;
  id: string;
}

/**
 * Right-click menu on a planted plant.
 *
 * Duplicating is the one thing a designer does constantly — planting is done in
 * threes and fives, not ones — and until now it meant going back to the library
 * and dragging the same species out again, losing your place in a list of
 * thirty. The copy lands beside the original with a fresh seed, so it reads as
 * a second plant of the same kind rather than a clone of the same individual.
 */
export function PlantMenu({
  menu,
  onClose,
}: {
  menu: MenuAt;
  onClose: () => void;
}) {
  const plants = useStore((s) => s.plants);
  const duplicatePlant = useStore((s) => s.duplicatePlant);
  const removePlant = useStore((s) => s.removePlant);

  const plant = plants.find((p) => p.id === menu.id);
  if (!plant) return null;
  const species = getSpecies(plant.speciesId);
  const tally = plants.filter((p) => p.speciesId === plant.speciesId).length;

  return (
    <>
      <button className="menu-shield" onClick={onClose} aria-label="Close menu" />
      <div className="plant-menu" style={{ left: menu.x, top: menu.y }} role="menu">
        <div className="plant-menu-head">
          {species.common}
          <span>
            {tally} on plan
          </span>
        </div>
        <button
          role="menuitem"
          onClick={() => {
            duplicatePlant(menu.id);
            onClose();
          }}
        >
          Add another <kbd>⌘D</kbd>
        </button>
        <button
          role="menuitem"
          className="danger"
          onClick={() => {
            removePlant(menu.id);
            onClose();
          }}
        >
          Remove <kbd>⌫</kbd>
        </button>
      </div>
    </>
  );
}
