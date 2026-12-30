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

/**
 * What was drawn on each off-screen canvas. Kept beside the canvas rather than
 * on it, because the sun map uses one canvas again and again: its notes only
 * grow, and two drawings compared as text would differ by them.
 */
const offScreen = new WeakMap<object, Instruction[]>();

/** Gives Node the two browser things the drawing code reaches for by name. */
export function installCanvas(): void {
  Object.assign(globalThis, {
    Path2D: RecordedPath,
    document: {
      createElement: () => {
        const { ctx, log } = record();
        const canvas = { width: 0, height: 0, getContext: () => ctx };
        offScreen.set(canvas, log);
        return canvas;
      },
    },
  });
}

export function marks(log: Instruction[]): number {
  return log.filter((i) => MARKS.has(i.name)).length;
}

/** A number that went wrong before it was written into a colour or a label. */
const SPOILT = /NaN|Infinity|undefined/;

/**
 * Whether anything in here is not a real number, however it was sent: on its
 * own, in a path, in a gradient's stops, written into the text of a colour, a
 * blur or a label, or on an off-screen canvas that is then copied over.
 */
function isBroken(value: unknown): boolean {
  if (typeof value === 'number') return !Number.isFinite(value);
  if (typeof value === 'string') return SPOILT.test(value);
  if (Array.isArray(value)) return value.some(isBroken);
  if (typeof value !== 'object' || value === null) return value === undefined;
  if (value instanceof RecordedPath) return isBroken(value.steps);
  if ('args' in value) return isBroken(value.args);
  if ('stops' in value) return isBroken(value.stops);
  return isBroken(offScreen.get(value) ?? []);
}

/** The instructions a real canvas would skip, or throw at. */
export function broken(log: Instruction[]): Instruction[] {
  return log.filter(isBroken);
}

/** The last picture put on an off-screen canvas and copied over, as its pixels. */
export function copiedPixels(log: Instruction[]): Uint8ClampedArray | null {
  const last = (from: Instruction[] | undefined, name: string) =>
    from?.filter((i) => i.name === name).pop()?.args[0];
  const source = last(log, 'drawImage');
  if (typeof source !== 'object' || source === null) return null;
  const image = last(offScreen.get(source), 'putImageData');
  if (typeof image !== 'object' || image === null || !('data' in image)) return null;
  return image.data instanceof Uint8ClampedArray ? image.data : null;
}
