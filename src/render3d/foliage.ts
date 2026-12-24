import type { Species } from '../model/types';

/**
 * Which leaf and which flower a plant wears.
 *
 * The plant data says how big, what colour and when, but not what a leaf looks
 * like, because the sketch never needed to know. Close up it is most of what
 * tells a maple from a birch, so it is worked out here from the genus. Anything
 * not named gets an ordinary oval leaf, which is right far more often than not.
 */
export type LeafKind = 'ovate' | 'palmate' | 'needle' | 'small' | 'broad' | 'blade' | 'frond';
export type BloomKind = 'blossom' | 'single' | 'daisy' | 'floret' | 'plume' | 'berry';

export const LEAF_KINDS: LeafKind[] = [
  'ovate',
  'palmate',
  'needle',
  'small',
  'broad',
  'blade',
  'frond',
];
export const BLOOM_KINDS: BloomKind[] = ['blossom', 'single', 'daisy', 'floret', 'plume', 'berry'];

const PALMATE = new Set([
  'Acer', 'Liquidambar', 'Fatsia', 'Vitis', 'Parthenocissus', 'Hedera', 'Humulus', 'Passiflora',
]);
const NEEDLE = new Set([
  'Lavandula', 'Erica', 'Santolina', 'Tamarix', 'Leptospermum', 'Asparagus', 'Foeniculum',
]);
const SMALL = new Set([
  'Buxus', 'Lonicera', 'Berberis', 'Cotoneaster', 'Hebe', 'Ligustrum', 'Osmanthus', 'Olea',
  'Pittosporum', 'Escallonia', 'Euonymus', 'Sarcococca', 'Pyracantha', 'Convolvulus', 'Cistus',
  'Nepeta', 'Salvia', 'Gleditsia', 'Jasminum', 'Clematis', 'Trachelospermum',
]);
const DAISY = new Set([
  'Echinacea', 'Rudbeckia', 'Helenium', 'Cosmos', 'Aster', 'Symphyotrichum', 'Leucanthemum',
  'Coreopsis', 'Anemone', 'Tagetes', 'Brachyglottis', 'Dahlia', 'Leontopodium', 'Ligularia',
]);

export function sprigOf(species: Species): LeafKind {
  if (species.type === 'conifer' && species.genus !== 'Ginkgo') return 'needle';
  if (PALMATE.has(species.genus)) return 'palmate';
  if (NEEDLE.has(species.genus)) return 'needle';
  if (SMALL.has(species.genus)) return 'small';
  return 'ovate';
}

/** How big one sprig is, in metres, tip to tip. */
export function sprigSize(kind: LeafKind): number {
  if (kind === 'needle') return 0.1;
  if (kind === 'small') return 0.13;
  return 0.21;
}

export function bloomOf(species: Species): BloomKind {
  if (DAISY.has(species.genus)) return 'daisy';
  // Shrubs and trees flower in trusses; something soft and low, one at a time.
  return species.type === 'shrub' || species.type === 'tree' || species.type === 'climber'
    ? 'blossom'
    : 'single';
}

/** Catkins and green tassels: there, but not something a photograph shows. */
export function isShowy(species: Species): boolean {
  return !/catkin|inconspicuous|insignificant|green/i.test(species.flowerColour);
}
