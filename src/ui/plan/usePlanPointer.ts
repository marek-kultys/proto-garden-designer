import { useCallback, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { isOnObserver, plantAt, sightHandleAt, structureAt } from '../../model/hits';
import type { ShadeGrid } from '../../model/shade';
import type { Vec2 } from '../../model/types';
import { toPlot, type Viewport } from '../../render/viewport';
import { isDrawingTool, type AppState } from '../../state/store';
import { readoutAt, selectedCornerAt } from './readout';

type DragMode =
  | { kind: 'none' }
  | { kind: 'plant'; id: string; grabX: number; grabY: number }
  | { kind: 'structure'; id: string; lastX: number; lastY: number }
  | { kind: 'structure-point'; id: string; index: number }
  | { kind: 'sight'; end: 'a' | 'b' }
  | { kind: 'observer' };

type CanvasPointer = PointerEvent<HTMLCanvasElement>;

/** Long press, in milliseconds, and how far a finger may stray during one. */
const PRESS_MS = 480;
const PRESS_SLOP = 8;

/**
 * How much room at the foot of the plan the readout needs to itself.
 *
 * The pill is pinned to the bottom of the plan, which is where it is least in
 * the way — until the thing you are pointing at is down there too, and then it
 * lands squarely on top of it. What has to clear it is not the pointer but the
 * plant drawn around the pointer, so the band is wider than the pill: a hundred
 * and ten pixels covers it and a good-sized canopy. Capped as a share of the
 * height so that a short plan does not keep the readout permanently aloft.
 */
const FOOT_OF_THE_PLAN = 110;

function nearTheFoot(height: number, y: number): boolean {
  return y > height - Math.min(FOOT_OF_THE_PLAN, height * 0.3);
}

/**
 * What a press at this point takes hold of, in order of precedence.
 *
 * A corner of the selected structure wins over anything under it: you have
 * already said which thing you are working on by selecting it. Structures come
 * after plants, because a shrub standing in a raised bed should be what you
 * grab, not the bed underneath it.
 */
function grabAt(state: AppState, p: Vec2, scale: number): DragMode {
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

/** Carry whatever is held to a new point. Returns what is held afterwards. */
function carry(state: AppState, held: DragMode, p: Vec2): DragMode {
  switch (held.kind) {
    case 'plant':
      state.movePlant(held.id, { x: p.x - held.grabX, y: p.y - held.grabY });
      return held;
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

interface MenuControl {
  open: (clientX: number, clientY: number, id: string) => void;
  close: () => void;
}

/** Everything a mouse or a finger does on the plan. */
export function usePlanPointer(
  state: AppState,
  viewport: Viewport,
  shadeGrid: ShadeGrid | null,
  menu: MenuControl,
) {
  /**
   * What is under the cursor, and whether the readout has to get out of its
   * way. One piece of state rather than two, because the text and its place are
   * decided by the same pointer move and must never disagree.
   */
  const [hover, setHover] = useState<{ text: string; aloft: boolean } | null>(null);
  const drag = useRef<DragMode>({ kind: 'none' });
  // Long press stands in for right-click on a touchscreen, where there is no
  // second button to press.
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const { scale } = viewport;

  const cancelPress = useCallback(() => {
    if (press.current) {
      window.clearTimeout(press.current.timer);
      press.current = null;
    }
  }, []);

  /*
   * Where on the plot a pointer is, in metres.
   *
   * Reads the canvas off the event rather than out of a ref: every caller is a
   * handler on the canvas itself, so `currentTarget` is that canvas and the type
   * says so. There is no absent case to handle, rather than one handled by
   * asserting it cannot happen.
   */
  const localPoint = (e: MouseEvent<HTMLCanvasElement>): Vec2 => {
    const rect = e.currentTarget.getBoundingClientRect();
    return toPlot(viewport, e.clientX - rect.left, e.clientY - rect.top);
  };

  const onPointerDown = (e: CanvasPointer) => {
    const p = localPoint(e);
    menu.close();

    if (isDrawingTool(state.tool)) {
      state.pushDraftPoint(p);
      // An oval is two opposite corners and nothing else, so the second click
      // has said everything there is to say. Waiting for an Enter that could
      // add nothing would be asking for a keystroke to confirm a decision
      // already made.
      if (state.tool === 'draw-oval-bed' && state.draft.length >= 1) state.commitDraft();
      return;
    }

    const grabbed = grabAt(state, p, scale);
    if (grabbed.kind === 'none') state.select(null);
    if (grabbed.kind === 'plant') state.select(grabbed.id);
    if (grabbed.kind === 'structure') state.selectStructure(grabbed.id);
    if (grabbed.kind === 'none') return;

    drag.current = grabbed;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (grabbed.kind === 'plant' && e.pointerType !== 'mouse') {
      const { clientX, clientY } = e;
      press.current = {
        x: clientX,
        y: clientY,
        timer: window.setTimeout(() => menu.open(clientX, clientY, grabbed.id), PRESS_MS),
      };
    }
  };

  const onPointerMove = (e: CanvasPointer) => {
    const p = localPoint(e);

    // Any real movement means this is a drag, not a press-and-hold.
    const from = press.current;
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > PRESS_SLOP) cancelPress();

    if (isDrawingTool(state.tool)) {
      state.setDraftCursor(p);
      return;
    }
    if (drag.current.kind !== 'none') {
      drag.current = carry(state, drag.current, p);
      return;
    }

    // Idle: report what is under the cursor, somewhere it is not covering it.
    const text = readoutAt(state, shadeGrid, p, scale);
    const rect = e.currentTarget.getBoundingClientRect();
    setHover(
      text === null ? null : { text, aloft: nearTheFoot(rect.height, e.clientY - rect.top) },
    );
  };

  const endDrag = (e: CanvasPointer) => {
    cancelPress();
    if (drag.current.kind === 'none') return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    drag.current = { kind: 'none' };
  };

  const onContextMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const plant = plantAt(state.plants, state.time.year, localPoint(e), scale);
    if (plant === undefined) {
      menu.close();
      return;
    }
    state.select(plant.id);
    menu.open(e.clientX, e.clientY, plant.id);
  };

  return {
    hover,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onPointerLeave: () => setHover(null),
      onDoubleClick: () => {
        if (isDrawingTool(state.tool)) state.commitDraft();
      },
      onContextMenu,
    },
  };
}
