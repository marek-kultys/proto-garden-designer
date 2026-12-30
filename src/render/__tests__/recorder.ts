/**
 * A canvas that writes down what it is told instead of drawing it.
 *
 * The drawing code's output is a picture, and a unit test has no canvas to look
 * at one on. What it can have is the list of instructions: every line, fill and
 * colour, in order. That is enough to ask whether a plant was drawn at all,
 * whether anything was sent to nowhere, and whether two runs agree, which is
 * where drawing faults have actually been. What the result looks like is still
 * a question for `scripts/check-drawing.mjs` and a pair of eyes.
 */

export interface Instruction {
  name: string;
  args: unknown[];
}

/** The instructions that leave a mark, as opposed to setting one up. */
const MARKS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'drawImage']);

/** Stands in for the browser's own, so a filled path can be inspected too. */
class RecordedPath {
  readonly steps: Instruction[] = [];
}
for (const name of [
  'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'rect', 'closePath',
]) {
  Object.defineProperty(RecordedPath.prototype, name, {
    value(this: RecordedPath, ...args: unknown[]) {
      this.steps.push({ name, args });
    },
  });
}
Object.defineProperty(RecordedPath.prototype, 'addPath', {
  value(this: RecordedPath, other: RecordedPath) {
    this.steps.push(...other.steps);
  },
});

export interface Recording {
  ctx: CanvasRenderingContext2D;
  log: Instruction[];
}

export function record(): Recording {
  const log: Instruction[] = [];
  const gradient = (name: string) => (...args: unknown[]) => {
    const stops: Instruction[] = [];
    log.push({ name, args });
    return { stops, addColorStop: (...stop: unknown[]) => stops.push({ name: 'stop', args: stop }) };
  };
  const special: Record<string, unknown> = {
    createLinearGradient: gradient('createLinearGradient'),
    createRadialGradient: gradient('createRadialGradient'),
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
    measureText: (text: string) => ({ width: text.length * 6 }),
  };
  const values: Record<string, unknown> = {};
  const target = new Proxy(values, {
    get(_, name) {
      if (typeof name !== 'string') return undefined;
      if (name in special) return special[name];
      if (name in values) return values[name];
      return (...args: unknown[]) => {
        log.push({ name, args });
      };
    },
    set(_, name, value: unknown) {
      if (typeof name !== 'string') return false;
      values[name] = value;
      log.push({ name: `${name}=`, args: [value] });
      return true;
    },
  });
  return { ctx: target as unknown as CanvasRenderingContext2D, log };
}

/** Gives Node the two browser things the drawing code reaches for by name. */
export function installCanvas(): void {
  Object.assign(globalThis, {
    Path2D: RecordedPath,
    document: {
      createElement: () => {
        const { ctx } = record();
        return { width: 0, height: 0, getContext: () => ctx };
      },
    },
  });
}

export function marks(log: Instruction[]): number {
  return log.filter((i) => MARKS.has(i.name)).length;
}

/** Every number sent anywhere, including inside paths and gradients. */
export function numbers(value: unknown, into: number[] = []): number[] {
  if (typeof value === 'number') into.push(value);
  else if (Array.isArray(value)) for (const v of value) numbers(v, into);
  else if (value instanceof RecordedPath) numbers(value.steps, into);
  else if (typeof value === 'object' && value !== null && 'args' in value) numbers(value.args, into);
  return into;
}
