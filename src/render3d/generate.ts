import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  NoBlending,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
  type Texture,
} from 'three';
import { eyeElevation } from '../model/panorama';
import { CAMERA_HEIGHT, photoEdge, standpoint } from '../model/sitePhotos';
import { polygonBounds } from '../model/geometry';
import { sunIntensity } from '../model/sun';
import { mulberry32 } from '../render/sketch';
import { goesAllRound, type PlacedPhoto } from '../render/joinPhotos';
import { lightingFor, type Lighting, type RGB } from '../render/palette';
import { BLOOM_KINDS, LEAF_KINDS } from './foliage';
import { groundHeight, paintGround } from './ground';
import type { Mesh3 } from './mesh';
import { buildGarden, type GardenView } from './scene';
import { sunDirection, verticalField, viewDirection } from './space';
import { surround, type Surroundings } from './surroundings';
import { bloomTextures, grain, leafTextures } from './textures';

/**
 * One finished picture of the garden.
 *
 * It is built like a long exposure. A graphics card is good at one hard-edged
 * light and bad at soft ones, but outdoors nearly everything soft — the shade
 * under a shrub, the fading edge of a tall tree's shadow — comes from light
 * arriving from many directions at once. So the scene is photographed many
 * times, each with the sun moved a hair within its own disc and one more patch
 * of sky switched on, and the exposures are averaged. It costs seconds, which
 * is why this sits behind a button, and it smooths every leaf edge as well.
 *
 * Nothing leaves the machine, and nothing is random: the same design from the
 * same spot gives the same picture.
 */
export interface GenerateOptions {
  width?: number;
  height?: number;
  exposures?: number;
  /** What is really round the garden. Any gap is filled with invented trees. */
  photos?: PlacedPhoto[];
  onProgress?: (share: number) => void;
  signal?: AbortSignal;
}

export type Generated =
  | { ok: true; image: Blob }
  | { ok: false; reason: 'unsupported' | 'cancelled' | 'failed'; detail: string };

function geometryOf(m: Mesh3): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.positions.taken(), 3));
  g.setAttribute('normal', new BufferAttribute(m.normals.taken(), 3));
  g.setAttribute('color', new BufferAttribute(m.colours.taken(), 3));
  g.setAttribute('uv', new BufferAttribute(m.uvs.taken(), 2));
  g.setIndex(new BufferAttribute(new Uint32Array(m.indices), 1));
  return g;
}

/**
 * A leaf, which is not a wall.
 *
 * Three departures from an ordinary surface. Light comes through it, so a leaf
 * between you and the sun glows instead of going black. It is lit by the mass
 * it belongs to whichever way it is turned. And its cut-out edge is divided by
 * its own transparency, or every leaf wears a thin black outline.
 */
function leafMaterial(map: Texture | null, through: number): MeshLambertMaterial {
  const material = new MeshLambertMaterial({
    map,
    alphaTest: map === null ? 0 : 0.42,
    side: DoubleSide,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        #ifdef USE_MAP
          diffuseColor.rgb /= max( 0.05, sampledDiffuseColor.a );
        #endif`,
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        ShaderChunk.lights_lambert_pars_fragment.replace(
          'vec3 irradiance = dotNL * directLight.color;',
          `float behind = saturate( - dot( geometryNormal, directLight.direction ) );
          vec3 irradiance = ( dotNL + behind * ${through.toFixed(2)} * vec3( 1.15, 1.1, 0.55 ) ) * directLight.color;`,
        ),
      );
  };
  material.customProgramCacheKey = () => `leaf-${through}`;
  return material;
}

const toLinear = ({ r, g, b }: RGB, from = 255): Color =>
  new Color().setRGB(r / from, g / from, b / from, SRGBColorSpace);

function parse(css: string): Color {
  const [r = 0, g = 0, b = 0] = (css.match(/[\d.]+/g) ?? []).map(Number);
  return toLinear({ r, g, b });
}

const SKY_VERTEX = `
  varying vec3 vWay;
  void main() {
    vWay = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`;

const SKY_FRAGMENT = `
  uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunTint; uniform float uDay;
  varying vec3 vWay;
  float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float noise( vec2 p ) {
    vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ),
                mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
  float cloud( vec2 p ) {
    float s = 0.0; float a = 0.5;
    for ( int i = 0; i < 6; i ++ ) { s += a * noise( p ); p = p * 2.03 + 17.0; a *= 0.5; }
    return s;
  }
  void main() {
    vec3 way = normalize( vWay );
    float up = max( 0.0, way.y );
    vec3 sky = mix( uLow, uTop, pow( smoothstep( 0.0, 0.62, up ), 0.62 ) );
    float near = max( 0.0, dot( way, uSun ) );
    sky += uSunTint * ( 0.22 * pow( near, 9.0 ) + 0.7 * pow( near, 180.0 ) ) * uDay;
    vec2 flatWay = way.xz / ( up + 0.16 );
    float c = smoothstep( 0.5, 0.7, cloud( flatWay * 2.1 + 5.2 ) ) * smoothstep( 0.02, 0.2, up );
    sky = mix( sky, mix( uLow, vec3( 1.0 ), 0.72 ) * ( 0.35 + 0.65 * uDay ), c * 0.62 );
    gl_FragColor = vec4( sky, 1.0 );
  }`;

const FLAT_VERTEX = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

/** Film: highlights roll off instead of clipping, and corners fall a little. */
const FILM_FRAGMENT = `
  uniform sampler2D uMap; uniform float uExposure;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D( uMap, vUv ).rgb * uExposure * 2.3;
    vec2 off = vUv - 0.5;
    c *= 1.0 - 0.34 * dot( off, off );
    // By brightness first and by colour second: rolled off colour by colour, a
    // sunlit lawn goes neon and a delphinium goes electric.
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    float t = l * ( 1.0 + l / 14.0 ) / ( 1.0 + l );
    vec3 even = c * t / max( l, 1e-4 );
    vec3 split = c * ( 1.0 + c / 14.0 ) / ( 1.0 + c );
    c = mix( even, split, 0.6 );
    c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 0.93 );
    c = clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.34 ), 0.0, 1.0 );
    c = mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
    gl_FragColor = vec4( c, 1.0 );
  }`;

/** The order things are drawn in; the garden itself is 0 and comes last. */
const SCENERY = -2;
const PHOTOGRAPHS = -1;

/** How brightly a garden is lit in the finished picture, before the film. */
function lightFalling(light: Lighting): number {
  const sun = Math.PI * 1.9 * sunIntensity(light.altitude);
  return sun * Math.max(0, Math.sin((light.altitude * Math.PI) / 180)) + Math.PI * (0.12 + 0.68 * light.daylight) * 0.55;
}
const exposureFor = (falling: number) => 3.05 / Math.max(0.3, falling) ** 0.86;

/**
 * The hour, for photographs that were taken at another one.
 *
 * They are taken to be of an ordinary bright day, and are dimmed and warmed by
 * as much as the drawn garden is between then and now. It cannot move their
 * shadows, or light a window.
 */
function photoLight(light: Lighting, shown: number): Color {
  const bright = lightingFor(45, 180);
  const usual = lightFalling(bright);
  const strength = Math.min(1.1, shown / (usual * exposureFor(usual)));
  const tone = (from: Lighting) => {
    const c = parse(from.skyBottom).lerp(toLinear(from.sun, 1), Math.min(1, sunIntensity(from.altitude)));
    return c.multiplyScalar(1 / Math.max(0.02, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));
  };
  const now = tone(light);
  const then = tone(bright);
  // Most of the change of colour, not all: eyes and cameras both adjust.
  const shift = (a: number, b: number) => strength * (a / Math.max(0.05, b)) ** 0.7;
  return new Color(shift(now.r, then.r), shift(now.g, then.g), shift(now.b, then.b));
}

/** Let the page breathe between exposures, so that it can show progress. */
const breathe = () => new Promise<void>((done) => setTimeout(done, 0));

export async function generatePicture(
  view: GardenView,
  light: Lighting,
  options: GenerateOptions = {},
): Promise<Generated> {
  const width = options.width ?? 1920;
  const height = options.height ?? 1080;
  const exposures = options.exposures ?? 72;

  const canvas = document.createElement('canvas');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  } catch (error) {
    return { ok: false, reason: 'unsupported', detail: error instanceof Error ? error.message : String(error) };
  }

  // Everything handed to the graphics card, to be handed back at the end.
  const held: Array<{ dispose: () => void }> = [];
  const hold = <T extends { dispose: () => void }>(thing: T): T => {
    held.push(thing);
    return thing;
  };

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;

    // A phone has the pixels but not the memory for a full garden of leaves.
    const modest = window.matchMedia('(pointer: coarse)').matches;
    const photos = options.photos ?? [];
    const garden = buildGarden(view, modest ? 45_000 : 190_000, modest ? 0.5 : 1, !goesAllRound(photos));
    const scene = new Scene();

    const show = (mesh: Mesh3, material: Material, shadows = true): void => {
      if (mesh.empty) return;
      const object = new Mesh(hold(geometryOf(mesh)), material);
      object.castShadow = shadows;
      object.receiveShadow = shadows;
      object.frustumCulled = false;
      // Scenery first, so that photographs can be laid over it.
      if (!shadows) object.renderOrder = SCENERY;
      scene.add(object);
    };
    const solid = (map: Texture | null) =>
      hold(new MeshLambertMaterial({ map: map === null ? null : hold(map), vertexColors: true, side: DoubleSide }));

    const leaves = leafTextures();
    const blooms = bloomTextures();
    for (const kind of LEAF_KINDS) {
      const map = leaves[kind];
      if (map !== null) hold(map);
      const material = hold(leafMaterial(map, 0.75));
      show(garden.plants.leaves[kind], material);
      show(garden.backdrop.leaves[kind], material, false);
    }
    for (const kind of BLOOM_KINDS) {
      show(garden.plants.blooms[kind], hold(leafMaterial(hold(blooms[kind]), kind === 'berry' ? 0 : 0.5)));
    }
    const bark = solid(grain('bark'));
    show(garden.plants.wood, bark);
    show(garden.backdrop.wood, bark, false);
    const heart = solid(null);
    show(garden.plants.core, heart);
    show(garden.backdrop.core, heart, false);
    show(garden.built.masonry, solid(grain('masonry')));
    show(garden.built.timber, solid(grain('boards')));
    show(garden.built.soil, solid(null));
    const blades = hold(leafMaterial(null, 0.4));
    show(garden.lawn, blades);

    const painted = paintGround(garden.ground, Math.min(renderer.capabilities.maxTextureSize, modest ? 2048 : 4096));
    const turf = hold(new CanvasTexture(painted.image));
    turf.colorSpace = SRGBColorSpace;
    turf.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new Mesh(hold(geometryOf(painted.mesh)), hold(new MeshLambertMaterial({ map: turf, side: DoubleSide })));
    floor.receiveShadow = true;
    floor.frustumCulled = false;
    floor.renderOrder = SCENERY;
    scene.add(floor);

    // ---- light ---------------------------------------------------------------
    const way = sunDirection(light.altitude, light.azimuth, view.site);
    const strength = Math.PI * 1.9 * sunIntensity(light.altitude);
    const skyStrength = Math.PI * (0.12 + 0.68 * light.daylight);
    const sunTint = toLinear(light.sun, 1);
    const skyTop = parse(light.skyTop);
    const skyLow = parse(light.skyBottom);
    // Set the exposure as a camera would, by how much light is falling: most of
    // the way to correct, so that dusk still looks like dusk.
    const falling = lightFalling(light);
    const exposure = exposureFor(falling);
    const skyGain = 0.86 / exposure;

    const b = polygonBounds(view.plot);
    const middle = new Vector3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
    let reach = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2;
    for (const p of view.plants) reach = Math.max(reach, Math.hypot(p.x - middle.x, p.y - middle.z));
    reach += 5;

    const lamp = (): DirectionalLight => {
      const l = new DirectionalLight(0xffffff, 1);
      l.castShadow = true;
      l.shadow.mapSize.set(modest ? 2048 : 4096, modest ? 2048 : 4096);
      const c = l.shadow.camera;
      c.left = -reach;
      c.right = reach;
      c.top = reach;
      c.bottom = -reach;
      c.near = 1;
      c.far = reach * 6;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.015;
      l.target.position.copy(middle);
      scene.add(l, l.target);
      hold(l);
      return l;
    };
    const sun = lamp();
    sun.color.copy(sunTint);
    sun.intensity = strength;
    const patch = lamp();
    // Light bounced off the lawn and everything else, which arrives from below.
    const bounce = new HemisphereLight(skyLow, new Color(0.3, 0.32, 0.17), falling * 0.24);
    scene.add(bounce);

    const dome = new Mesh(
      hold(new SphereGeometry(500, 48, 32)),
      hold(
        new ShaderMaterial({
          vertexShader: SKY_VERTEX,
          fragmentShader: `uniform float uGain;${SKY_FRAGMENT.replace('vec4( sky, 1.0 )', 'vec4( sky * uGain, 1.0 )')}`,
          side: BackSide,
          depthWrite: false,
          uniforms: {
            uTop: { value: skyTop.clone().multiplyScalar(0.72) },
            uLow: { value: skyLow },
            uSun: { value: new Vector3(...way) },
            uSunTint: { value: sunTint },
            uDay: { value: light.daylight },
            uGain: { value: skyGain },
          },
        }),
      ),
    );
    dome.frustumCulled = false;
    dome.renderOrder = SCENERY;
    scene.add(dome);
    scene.fog = new FogExp2(skyLow.clone().multiplyScalar(skyGain), 0.0125);

    // ---- camera --------------------------------------------------------------
    const { observer, site } = view;
    const camera = new PerspectiveCamera(verticalField(observer.fov, width / height), width / height, 0.08, 1200);
    const eye = new Vector3(
      observer.x,
      groundHeight(garden.ground, observer.x, observer.y) + eyeElevation(observer),
      observer.y,
    );
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(new Vector3(...viewDirection(observer, site))));

    // ---- the real surroundings -----------------------------------------------
    if (photos.length > 0) {
      const spot = standpoint(view.plot);
      const around: Surroundings = await surround({
        photos,
        edge: photoEdge(view.plot, observer),
        taken: new Vector3(spot.x, groundHeight(garden.ground, spot.x, spot.y) + CAMERA_HEIGHT, spot.y),
        eye,
        light: photoLight(light, falling * exposure),
        exposure,
        across: Math.min(5760, renderer.capabilities.maxTextureSize, modest ? 4096 : 5760),
        pause: breathe,
      });
      hold(around);
      around.layer.renderOrder = PHOTOGRAPHS;
      scene.add(around.layer);
      // The same lawn again, but only as far as the photographs, which have
      // ground of their own.
      around.keepInside(blades);
      const kept = new Mesh(
        floor.geometry,
        around.keepInside(hold(new MeshLambertMaterial({ map: turf, side: DoubleSide }))),
      );
      kept.receiveShadow = true;
      kept.frustumCulled = false;
      scene.add(kept);
    }

    // ---- the exposures -------------------------------------------------------
    const frame = hold(new WebGLRenderTarget(width, height, { type: HalfFloatType, samples: 4 }));
    const film = hold(new WebGLRenderTarget(width, height, { type: HalfFloatType, depthBuffer: false }));
    const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sheet = hold(new PlaneGeometry(2, 2));
    const add = hold(
      new ShaderMaterial({
        vertexShader: FLAT_VERTEX,
        fragmentShader: `uniform sampler2D uMap; uniform float uShare; varying vec2 vUv;
          void main() { gl_FragColor = vec4( min( texture2D( uMap, vUv ).rgb, vec3( 40.0 ) ) * uShare, 1.0 ); }`,
        uniforms: { uMap: { value: frame.texture }, uShare: { value: 1 / exposures } },
        blending: AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const adder = new Scene();
    adder.add(new Mesh(sheet, add));

    renderer.setRenderTarget(film);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();

    const rng = mulberry32(20260);
    const across = new Vector3(...way).cross(new Vector3(0.01, 1, 0)).normalize();
    const over = new Vector3(...way).cross(across).normalize();
    const shift = new Vector2();
    for (let i = 0; i < exposures; i += 1) {
      if (options.signal?.aborted === true) return { ok: false, reason: 'cancelled', detail: 'stopped' };
      // The sun, somewhere within a disc a little wider than its real one:
      // haze does the widening on most days that are not perfectly clear.
      const turn = i * 2.39996;
      const off = Math.sqrt((i + 0.5) / exposures) * 0.0135;
      const from = new Vector3(...way)
        .addScaledVector(across, Math.cos(turn) * off)
        .addScaledVector(over, Math.sin(turn) * off);
      sun.position.copy(middle).addScaledVector(from, reach * 3);
      sun.visible = strength > 0.001;
      // One patch of sky, every patch getting its turn over the whole picture.
      const y = 0.05 + 0.95 * ((i * 0.61803 + 0.5) % 1);
      const round = i * 2.39996 * 1.7 + 0.6;
      const level = Math.sqrt(1 - y * y);
      patch.position
        .copy(middle)
        .addScaledVector(new Vector3(Math.cos(round) * level, y, Math.sin(round) * level), reach * 3);
      patch.color.copy(skyLow).lerp(skyTop, y).lerp(new Color(1, 1, 1), 0.35);
      patch.intensity = skyStrength * 1.25;
      // And the camera by less than a pixel, which is what softens the edges.
      shift.set(rng() - 0.5, rng() - 0.5);
      camera.setViewOffset(width, height, shift.x, shift.y, width, height);

      renderer.setRenderTarget(frame);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      renderer.setRenderTarget(film);
      renderer.autoClear = false;
      renderer.render(adder, flat);

      options.onProgress?.((i + 1) / exposures);
      if (i % 2 === 1) await breathe();
    }

    const develop = new Scene();
    develop.add(
      new Mesh(
        sheet,
        hold(
          new ShaderMaterial({
            vertexShader: FLAT_VERTEX,
            fragmentShader: FILM_FRAGMENT,
            uniforms: { uMap: { value: film.texture }, uExposure: { value: exposure } },
            blending: NoBlending,
            depthTest: false,
          }),
        ),
      ),
    );
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    renderer.render(develop, flat);
    const image = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (image === null) return { ok: false, reason: 'failed', detail: 'the image could not be written' };
    return { ok: true, image };
  } catch (error) {
    return { ok: false, reason: 'failed', detail: error instanceof Error ? error.message : String(error) };
  } finally {
    for (const thing of held) thing.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
