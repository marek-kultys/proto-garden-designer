import { isOnObserver, plantAt, sightHandleAt, structureAt } from '../../model/hits';
import type { Vec2 } from '../../model/types';
import type { AppState } from '../../state/store';
import { selectedCornerAt } from './readout';

/** What the pointer has hold of, and whatever is needed to carry it. */
export type DragMode =
  | { kind: 'none' }
  | { kind: 'plant'; id: string; grabX: number; grabY: number }
  | { kind: 'structure'; id: string; lastX: number; lastY: number }
  | { kind: 'structure-point'; id: string; index: number }
  | { kind: 'sight'; end: 'a' | 'b' }
  | { kind: 'observer' };

/**
 * What a press at this point takes hold of, in order of precedence.
 *
 * A corner of the selected structure wins over anything under it: you have
 * already said which thing you are working on by selecting it. Structures come
 * after plants, because a shrub standing in a raised bed should be what you
 * grab, not the bed underneath it.
 */
export function grabAt(state: AppState, p: Vec2, scale: number): DragMode {
  if (state.stageView === 'panorama' && isOnObserver(state.observer, p, scale)) {
    return { kind: 'observer' };
  }
  if (state.stageView === 'elevation') {
    const end = sightHandleAt(state.sightLine, p, scale);
    if (end !== null) return { kind: 'sight', end };
  }
  const index = selectedCornerAt(state, p, scale);
  if (index !== null && state.selectedStructureId !== null) {
    return { kind: 'structure-point', id: state.selectedStructureId, index };
  }
  const plant = plantAt(state.plants, state.time.year, p, scale);
  if (plant !== undefined) {
    return { kind: 'plant', id: plant.id, grabX: p.x - plant.x, grabY: p.y - plant.y };
  }
  const structure = structureAt(state.structures, p, scale);
  if (structure !== undefined) {
    return { kind: 'structure', id: structure.id, lastX: p.x, lastY: p.y };
  }
  return { kind: 'none' };
}

/**
 * Carry whatever is held to a new point. Returns what is held afterwards.
 *
 * `inView` stops it at the edge of the plan: something let go of behind the view
 * below, or past the edge, cannot be taken hold of again. For a plant that is
 * asked of its middle rather than of the pointer, because the leaf it was held
 * by may not be there when the garden is wound back to its first year.
 */
export function carry(
  state: AppState,
  held: DragMode,
  pointer: Vec2,
  inView: (p: Vec2) => Vec2,
): DragMode {
  if (held.kind === 'plant') {
    state.movePlant(held.id, inView({ x: pointer.x - held.grabX, y: pointer.y - held.grabY }));
    return held;
  }
  const p = inView(pointer);
  switch (held.kind) {
    case 'sight':
      state.setSightEnd(held.end, p);
      return held;
    case 'observer':
      state.moveObserver(p);
      return held;
    case 'structure-point':
      state.moveStructurePoint(held.id, held.index, p);
      return held;
    case 'structure':
      // Moved by how far the pointer went, not to where it is: a wall is a run
      // of points with no single centre to snap to the cursor.
      state.moveStructure(held.id, { x: p.x - held.lastX, y: p.y - held.lastY });
      return { ...held, lastX: p.x, lastY: p.y };
    case 'none':
      return held;
  }
}
