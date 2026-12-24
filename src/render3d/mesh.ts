import { add, cross, scale, sub, unit, type V3 } from './space';

/**
 * Triangles, gathered by the hundred thousand.
 *
 * A garden is mostly leaves, and a leaf is two triangles, so what matters here
 * is that adding one is cheap. Everything of one material goes into one of
 * these and is handed to the graphics card in a single piece.
 */
class Numbers {
  data = new Float32Array(4096);
  size = 0;

  push(...values: number[]): void {
    if (this.size + values.length > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2 + values.length);
      bigger.set(this.data);
      this.data = bigger;
    }
    for (const v of values) this.data[this.size++] = v;
  }

  taken(): Float32Array {
    return this.data.slice(0, this.size);
  }
}

/** A colour as the light sees it: linear, 0 to 1, not the 0–255 of a hex code. */
export type Tint = V3;

export class Mesh3 {
  readonly positions = new Numbers();
  readonly normals = new Numbers();
  readonly colours = new Numbers();
  readonly uvs = new Numbers();
  readonly indices: number[] = [];

  get vertexCount(): number {
    return this.positions.size / 3;
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  vertex(p: V3, n: V3, c: Tint, u: number, v: number): number {
    const index = this.vertexCount;
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.colours.push(c[0], c[1], c[2]);
    this.uvs.push(u, v);
    return index;
  }

  /**
   * A flat card carrying a picture — a sprig, a flower.
   *
   * `light` is the direction the card is *lit* from, which is not the way it
   * faces. Sprigs lie every which way inside a canopy, and lit honestly each
   * would catch the sun at random and the tree would read as confetti. Lit as
   * part of the rounded mass they belong to, they read as a tree.
   */
  card(centre: V3, right: V3, up: V3, light: V3, c: Tint): void {
    const a = this.vertex(sub(sub(centre, right), up), light, c, 0, 0);
    this.vertex(sub(add(centre, right), up), light, c, 1, 0);
    this.vertex(add(add(centre, right), up), light, c, 1, 1);
    this.vertex(add(sub(centre, right), up), light, c, 0, 1);
    this.indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }

  /** A strip along a path: a grass blade, a strap leaf, a fern frond. */
  ribbon(path: V3[], widths: number[], side: V3, light: V3, c: Tint, tip: Tint = c): void {
    const last = path.length - 1;
    let previous = -1;
    path.forEach((p, i) => {
      const t = i / last;
      const half = scale(side, (widths[i] ?? 0) / 2);
      const tint: Tint = [
        c[0] + (tip[0] - c[0]) * t,
        c[1] + (tip[1] - c[1]) * t,
        c[2] + (tip[2] - c[2]) * t,
      ];
      const a = this.vertex(sub(p, half), light, tint, 0, t);
      this.vertex(add(p, half), light, tint, 1, t);
      if (previous >= 0) {
        this.indices.push(previous, previous + 1, a + 1, previous, a + 1, a);
      }
      previous = a;
    });
  }

  /** A round stem along a path, thick at one end and thin at the other. */
  tube(path: V3[], radii: number[], sides: number, c: Tint): void {
    let previous = -1;
    path.forEach((p, i) => {
      const before = path[Math.max(0, i - 1)];
      const after = path[Math.min(path.length - 1, i + 1)];
      const along = unit(sub(after, before));
      const across = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const other = cross(along, across);
      const first = this.vertexCount;
      for (let s = 0; s <= sides; s += 1) {
        const turn = (s / sides) * Math.PI * 2;
        const n = add(scale(across, Math.cos(turn)), scale(other, Math.sin(turn)));
        this.vertex(add(p, scale(n, radii[i] ?? 0)), n, c, s / sides, p[1]);
      }
      if (previous >= 0) {
        for (let s = 0; s < sides; s += 1) {
          this.indices.push(previous + s, first + s, first + s + 1);
          this.indices.push(previous + s, first + s + 1, previous + s + 1);
        }
      }
      previous = first;
    });
  }

  /** A flat four-sided face, wound so that its normal points out. */
  face(a: V3, b: V3, c: V3, d: V3, tint: Tint, uSize = 1, vSize = 1): void {
    const n = unit(cross(sub(b, a), sub(d, a)));
    const i = this.vertex(a, n, tint, 0, 0);
    this.vertex(b, n, tint, uSize, 0);
    this.vertex(c, n, tint, uSize, vSize);
    this.vertex(d, n, tint, 0, vSize);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
}

/** The box a set of meshes occupies, or null when there is nothing in them. */
export function boundsOf(meshes: Iterable<Mesh3>): { min: V3; max: V3 } | null {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.positions.size; i += 1) {
      const axis = i % 3;
      const v = mesh.positions.data[i];
      if (v < min[axis]) min[axis] = v;
      if (v > max[axis]) max[axis] = v;
    }
  }
  if (min[0] === Infinity) return null;
  return { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] };
}
