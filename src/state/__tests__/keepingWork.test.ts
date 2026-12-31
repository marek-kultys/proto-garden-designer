import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatSaved } from '../../ui/projects/formatSaved';
import { isDirty, useStore } from '../store';
import { listProjects } from '../projectStorage';

/**
 * Not losing work, across saving, opening and undo.
 *
 * Each of these was a way to lose a garden, or to be told that one was safe
 * when it was not, found by using the app rather than by any test.
 */

const state = () => useStore.getState();
const PREFIX = 'garden-designer:project:';
const start = useStore.getState();
let kept: Map<string, string>;
let refuse = false;

const refusing = () => {
  if (refuse) throw new DOMException('no', 'QuotaExceededError');
};

beforeEach(() => {
  kept = new Map();
  refuse = false;
  vi.stubGlobal('window', {
    localStorage: {
      get length() {
        return kept.size;
      },
      key: (i: number) => [...kept.keys()][i] ?? null,
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => {
        refusing();
        kept.set(k, v);
      },
      removeItem: (k: string) => {
        refusing();
        kept.delete(k);
      },
    },
  });
  useStore.setState(start, true);
});
afterEach(() => vi.unstubAllGlobals());

/** Save a garden of so many plants under a name, and say what its id is. */
function keep(name: string, plants: number): string {
  state().newProject();
  for (let i = 0; i < plants; i += 1) state().addPlant('hosta-halcyon', { x: 2 + i, y: 3 });
  state().saveProjectAs(name);
  const { projectId } = state();
  if (projectId === null) throw new Error('expected it to be saved');
  return projectId;
}
const stored = (id: string) => {
  const { name, design } = JSON.parse(kept.get(PREFIX + id) ?? '{}');
  return { name, plants: design.plants.length };
};

describe('undoing the opening of a design', () => {
  it('goes back to the design that was open, name and all', () => {
    const one = keep('One plant', 1);
    const two = keep('Two plants', 2);
    state().openProject(one);
    state().undo();
    expect([state().projectId, state().projectName, isDirty(state())]).toEqual([two, 'Two plants', false]);

    state().saveProject();
    expect(stored(one)).toEqual({ name: 'One plant', plants: 1 });
    expect(stored(two)).toEqual({ name: 'Two plants', plants: 2 });

    state().redo();
    expect([state().projectId, state().plants.length]).toEqual([one, 1]);
  });

  it.each([
    ['starting a new one', () => state().newProject()],
    ['importing one', () => state().importDesign('Theirs', { plot: state().plot, plants: [], site: state().site, structures: [] })],
  ])('does the same for %s', (_what, leave) => {
    const two = keep('Two plants', 2);
    leave();
    expect(state().projectId).toBeNull();
    state().undo();
    expect([state().projectId, state().projectName]).toEqual([two, 'Two plants']);
  });

  it('keeps a design attached to its file when an edit from before the save is undone', () => {
    state().addPlant('hosta-halcyon', { x: 2, y: 3 });
    state().saveProject();
    const { projectId } = state();
    state().undo();
    expect(state().projectId).toBe(projectId);
    expect(isDirty(state())).toBe(true);
  });

  it('does not call a design saved that has been deleted meanwhile', () => {
    const two = keep('Two plants', 2);
    state().newProject();
    state().deleteSavedProject(two);
    state().undo();
    expect(state().plants).toHaveLength(2);
    expect([state().projectId, isDirty(state())]).toEqual([null, true]);
  });
});

describe('what counts as saved', () => {
  it('says an imported design is not', () => {
    keep('Two plants', 2);
    const { plot, site, structures, plants } = state();
    state().importDesign('Theirs', { plot, site, structures, plants });
    expect(isDirty(state())).toBe(true);
    state().saveProject();
    expect(isDirty(state())).toBe(false);
  });

  it('says a design whose saved copy was deleted is not', () => {
    state().deleteSavedProject(keep('Two plants', 2));
    expect(isDirty(state())).toBe(true);
  });

  it('has nothing to warn about before anything is done', () => {
    expect(isDirty(state())).toBe(false);
    keep('Two plants', 2);
    state().newProject();
    expect(isDirty(state())).toBe(false);
  });
});

describe('when the browser refuses', () => {
  it('says so about a delete and a rename, and changes neither', () => {
    const id = keep('Two plants', 2);
    refuse = true;
    expect(state().deleteSavedProject(id).ok).toBe(false);
    expect(state().renameProject('Other').ok).toBe(false);
    expect([state().projectId, state().projectName]).toEqual([id, 'Two plants']);
    expect(listProjects()).toHaveLength(1);
  });
});

describe('where a garden can be', () => {
  it('stays on the globe, so that what is saved can be opened', () => {
    state().setSite({ latitude: 95, longitude: -400 });
    expect([state().site.latitude, state().site.longitude]).toEqual([90, -180]);
    state().saveProject();
    const { projectId } = state();
    expect(state().openProject(projectId ?? '').ok).toBe(true);
  });

  it('keeps both ends of the sight line within reach', () => {
    state().setSightEnd('a', { x: 7, y: 300 });
    state().setSightEnd('b', { x: -300, y: 5 });
    expect(state().sightLine.a.y).toBeLessThan(12);
    expect(state().sightLine.b.x).toBeGreaterThan(-2);
    // A little outside the garden is allowed, as it is for the eye.
    state().setSightEnd('a', { x: 7, y: 10.5 });
    expect(state().sightLine.a.y).toBe(10.5);
  });
});

describe('the date a design was saved', () => {
  const today = new Date(2026, 11, 30, 12);
  it('gives the year only when it is not this one', () => {
    expect(formatSaved(new Date(2025, 2, 12, 9).toISOString(), today)).toMatch(/2025/);
    expect(formatSaved(new Date(2026, 2, 12, 9).toISOString(), today)).not.toMatch(/2026/);
  });
});
