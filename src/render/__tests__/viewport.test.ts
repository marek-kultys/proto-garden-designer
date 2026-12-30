import { describe, expect, it } from 'vitest';
import { fitViewport, keepInView, toScreen } from '../viewport';

describe('keeping what is dragged on the plan', () => {
  const size = { width: 900, height: 500 };
  const view = fitViewport({ minX: 0, minY: 0, maxX: 14, maxY: 10 }, size.width, size.height);

  it('leaves alone what is on show, inside the plot or beside it', () => {
    for (const p of [{ x: 7, y: 5 }, { x: 0, y: 10 }, { x: -1, y: 3 }]) {
      expect(keepInView(view, size, 12, p)).toEqual(p);
    }
  });

  it('stops anything else at the edge of the drawing', () => {
    const at = toScreen(view, keepInView(view, size, 12, { x: 900, y: -900 }));
    expect(at.x).toBeCloseTo(888);
    expect(at.y).toBeCloseTo(12);
  });
});
