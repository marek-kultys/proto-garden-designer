import {
  ClampToEdgeWrapping,
  CustomBlending,
  DataTexture,
  FloatType,
  BackSide,
  LinearFilter,
  Mesh,
  NearestFilter,
  OneMinusSrcAlphaFactor,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  SphereGeometry,
  SrcAlphaFactor,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Color,
  type Material,
} from 'three';
import type { Vec2 } from '../model/types';
import { distanceToEdge } from '../model/sitePhotos';
import { carrySkyUp, startJoin, type PlacedPhoto } from '../render/joinPhotos';

/**
 * Photographs of the site, standing round the 3D garden.
 *
 * They were all taken from one spot and the picture is taken from another, and
 * a photograph has no depth. Hung on the horizon they would be right only from
 * where they were taken: walk to the back of the garden and the fence comes
 * with you. So they are stood on the edge of the plot, where a boundary fence
 * really is, and meet the lawn there. What is really beyond the fence is a
 * little out of place, and more so the farther the viewer is from the middle.
 *
 * Two things follow that look arbitrary. Heights go back to normal gradually
 * above the fence, or from the far end of the garden the photographs would stop
 * short of the top of the picture. And only heights do: ease the sideways
 * correction the same way and every house and tree leans over.
 */
const STEPS = 2048;
const TOP = 60;
const BOTTOM = -40;

export interface Surroundings {
  layer: Mesh;
  /** Cut a material off at the edge of the plot, where the photographs begin. */
  keepInside: <T extends Material>(material: T) => T;
  dispose: () => void;
}

const VERTEX = `
  varying vec3 vWay;
  void main() {
    vWay = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`;

/** Metres to the edge in a direction, read between the two nearest steps. */
const REACH = `
  uniform sampler2D uEdge;
  float reachOf( vec2 way, int row ) {
    float at = fract( atan( way.x, - way.y ) / 6.2831853 ) * ${STEPS}.0;
    int a = int( at ) % ${STEPS};
    int b = ( a + 1 ) % ${STEPS};
    return mix( texelFetch( uEdge, ivec2( a, row ), 0 ).r, texelFetch( uEdge, ivec2( b, row ), 0 ).r, fract( at ) );
  }`;

/**
 * The film in `generate.ts` bends every colour, and a photograph has been
 * through a camera's version of that once already. So it is bent the opposite
 * way first, and comes out looking as it did when it went in.
 */
const FRAGMENT = `
  ${REACH}
  uniform sampler2D uPhotos; uniform vec3 uOffset; uniform vec3 uLight; uniform float uExposure;
  varying vec3 vWay;
  void main() {
    vec2 level = normalize( vWay.xz );
    float climb = vWay.y / length( vWay.xz );
    float reach = reachOf( level, 0 );
    vec2 spot = level * reach + uOffset.xz;
    float across = fract( atan( spot.x, - spot.y ) / 6.2831853 );
    float ease = smoothstep( 0.2, 1.4, climb );
    float rise = climb * mix( reach / length( spot ), 1.0, ease ) + ( 1.0 - ease ) * uOffset.y / length( spot );
    float up = min( degrees( atan( rise ) ), ${TOP}.0 );
    vec4 seen = texture2D( uPhotos, vec2( across, ( ${TOP}.0 - up ) / ${TOP - BOTTOM}.0 ) );
    if ( seen.a < 0.004 ) discard;
    vec3 want = clamp( seen.rgb * uLight, 0.0, 0.97 );
    vec3 c = want;
    for ( int i = 0; i < 4; i ++ ) {
      vec3 gone = c * 0.66 + 0.34 * c * c * ( 3.0 - 2.0 * c ) - want;
      c = clamp( c - gone / ( 0.66 + 2.04 * c * ( 1.0 - c ) ), 0.0, 1.0 );
    }
    vec3 film = 7.0 * ( ( c - 1.0 ) + sqrt( ( 1.0 - c ) * ( 1.0 - c ) + c * 4.0 / 14.0 ) );
    gl_FragColor = vec4( film / ( uExposure * 2.3 ), seen.a );
  }`;

export async function surround(options: {
  photos: PlacedPhoto[];
  /** The outline the photographs stand on. */
  edge: Vec2[];
  /** Where they were taken, and where the picture is being taken from. */
  taken: Vector3;
  eye: Vector3;
  /** What to multiply them by for the hour, being pictures of broad daylight. */
  light: Color;
  exposure: number;
  /** Texture size across, for the full circle. */
  across: number;
  pause: () => Promise<void>;
}): Promise<Surroundings> {
  const { photos, edge, taken, eye, light, exposure, across, pause } = options;

  const down = Math.round((across * (TOP - BOTTOM)) / 360);
  const join = startJoin(photos, { width: across, height: down, left: 0, right: 360, top: TOP, bottom: BOTTOM });
  for (let row = 0; row < down; row += 96) {
    join.fill(row, row + 96);
    await pause();
  }
  carrySkyUp(join.pixels, TOP, BOTTOM);
  const { data } = join.pixels;
  const picture = new DataTexture(new Uint8Array(data.buffer, data.byteOffset, data.length), across, down, RGBAFormat);
  picture.colorSpace = SRGBColorSpace;
  picture.wrapS = RepeatWrapping;
  picture.wrapT = ClampToEdgeWrapping;
  picture.minFilter = LinearFilter;
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;

  const reach = new Float32Array(STEPS * 2);
  for (let i = 0; i < STEPS; i += 1) {
    const angle = (i / STEPS) * 360;
    reach[i] = Math.max(0.3, distanceToEdge(edge, { x: eye.x, y: eye.z }, angle));
    reach[STEPS + i] = distanceToEdge(edge, { x: taken.x, y: taken.z }, angle);
  }
  const table = new DataTexture(reach, STEPS, 2, RedFormat, FloatType);
  table.minFilter = NearestFilter;
  table.magFilter = NearestFilter;
  table.needsUpdate = true;

  const shape = new SphereGeometry(400, 64, 48);
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    // Mixed over the scenery but still drawn among the solid things, in turn:
    // three.js would hold anything marked transparent back until after them.
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    uniforms: {
      uEdge: { value: table },
      uPhotos: { value: picture },
      uOffset: { value: eye.clone().sub(taken) },
      uLight: { value: light },
      uExposure: { value: exposure },
    },
  });
  const layer = new Mesh(shape, material);
  layer.position.copy(eye);
  layer.frustumCulled = false;
  // Whatever is drawn after this is in front of it, however far off.
  layer.onAfterRender = (renderer) => renderer.clearDepth();

  const spot = new Vector2(taken.x, taken.z);
  const keepInside = <T extends Material>(target: T): T => {
    const before = target.onBeforeCompile.bind(target);
    const key = target.customProgramCacheKey();
    target.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      shader.uniforms.uEdge = { value: table };
      shader.uniforms.uSpot = { value: spot };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vPlan;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlan = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vPlan; uniform vec2 uSpot;${REACH}`)
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          vec2 fromSpot = vPlan - uSpot;
          if ( length( fromSpot ) > 0.01 && length( fromSpot ) > reachOf( fromSpot, 1 ) ) discard;`,
        );
    };
    target.customProgramCacheKey = () => `${key}|inside`;
    return target;
  };

  return {
    layer,
    keepInside,
    dispose: () => {
      for (const thing of [picture, table, shape, material]) thing.dispose();
    },
  };
}
