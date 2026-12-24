/**
 * The parts of Three.js this app uses, described for the type checker.
 *
 * Three.js ships without types. The published ones, `@types/three`, are a
 * second dependency that brings six more with it, and a dependency here needs
 * asking for by name — so for the trial the few classes in use are written out.
 * If 3D stays, replace this file with that package.
 */
declare module 'three' {
  export const AdditiveBlending: number;
  export const NoBlending: number;
  export const BackSide: number;
  export const DoubleSide: number;
  export const HalfFloatType: number;
  export const LinearFilter: number;
  export const PCFShadowMap: number;
  export const RepeatWrapping: number;
  export const SRGBColorSpace: string;
  export const ShaderChunk: { lights_lambert_pars_fragment: string };

  export class Vector2 {
    constructor(x?: number, y?: number);
    x: number;
    y: number;
    set(x: number, y: number): this;
  }
  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    copy(v: Vector3): this;
    clone(): Vector3;
    add(v: Vector3): this;
    addScaledVector(v: Vector3, s: number): this;
    cross(v: Vector3): this;
    normalize(): this;
  }
  export class Color {
    constructor(r?: number, g?: number, b?: number);
    setRGB(r: number, g: number, b: number, colorSpace?: string): this;
    copy(c: Color): this;
    clone(): Color;
    lerp(c: Color, t: number): this;
    multiplyScalar(s: number): this;
  }

  export class BufferAttribute {
    constructor(array: Float32Array | Uint32Array, itemSize: number);
  }
  export class BufferGeometry {
    setAttribute(name: string, attribute: BufferAttribute): this;
    setIndex(index: BufferAttribute): this;
    dispose(): void;
  }
  export class PlaneGeometry extends BufferGeometry {
    constructor(width: number, height: number);
  }
  export class SphereGeometry extends BufferGeometry {
    constructor(radius: number, widthSegments: number, heightSegments: number);
  }
  export const ShapeUtils: {
    triangulateShape(contour: Vector2[], holes: Vector2[][]): Array<[number, number, number]>;
  };

  export class Texture {
    colorSpace: string;
    minFilter: number;
    magFilter: number;
    generateMipmaps: boolean;
    wrapS: number;
    wrapT: number;
    anisotropy: number;
    dispose(): void;
  }
  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export class Material {
    dispose(): void;
  }
  export class MeshLambertMaterial extends Material {
    constructor(options: {
      map?: Texture | null;
      alphaTest?: number;
      side?: number;
      vertexColors?: boolean;
    });
    onBeforeCompile: (shader: { vertexShader: string; fragmentShader: string }) => void;
    customProgramCacheKey: () => string;
  }
  export class ShaderMaterial extends Material {
    constructor(options: {
      vertexShader: string;
      fragmentShader: string;
      uniforms: Record<string, { value: unknown }>;
      side?: number;
      blending?: number;
      depthTest?: boolean;
      depthWrite?: boolean;
    });
  }

  export class Object3D {
    position: Vector3;
    visible: boolean;
    castShadow: boolean;
    receiveShadow: boolean;
    frustumCulled: boolean;
    add(...objects: Object3D[]): this;
    lookAt(target: Vector3): void;
  }
  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
  }
  export class Scene extends Object3D {
    fog: FogExp2 | null;
  }
  export class FogExp2 {
    constructor(color: Color, density: number);
  }

  export class PerspectiveCamera extends Object3D {
    constructor(fov: number, aspect: number, near: number, far: number);
    setViewOffset(fullWidth: number, fullHeight: number, x: number, y: number, width: number, height: number): void;
  }
  export class OrthographicCamera extends Object3D {
    constructor(left: number, right: number, top: number, bottom: number, near: number, far: number);
    left: number;
    right: number;
    top: number;
    bottom: number;
    near: number;
    far: number;
  }

  export class HemisphereLight extends Object3D {
    constructor(sky: Color, ground: Color, intensity: number);
  }
  export class DirectionalLight extends Object3D {
    constructor(color: number, intensity: number);
    color: Color;
    intensity: number;
    target: Object3D;
    shadow: { mapSize: Vector2; camera: OrthographicCamera; bias: number; normalBias: number };
    dispose(): void;
  }

  export class WebGLRenderTarget {
    constructor(
      width: number,
      height: number,
      options: { type?: number; samples?: number; depthBuffer?: boolean },
    );
    texture: Texture;
    dispose(): void;
  }
  export class WebGLRenderer {
    constructor(options: {
      canvas: HTMLCanvasElement;
      preserveDrawingBuffer?: boolean;
      powerPreference?: string;
    });
    autoClear: boolean;
    shadowMap: { enabled: boolean; type: number };
    capabilities: { maxTextureSize: number; getMaxAnisotropy(): number };
    setPixelRatio(ratio: number): void;
    setSize(width: number, height: number, updateStyle: boolean): void;
    setRenderTarget(target: WebGLRenderTarget | null): void;
    setClearColor(color: number, alpha: number): void;
    clear(): void;
    render(scene: Scene, camera: Object3D): void;
    dispose(): void;
    forceContextLoss(): void;
  }
}
