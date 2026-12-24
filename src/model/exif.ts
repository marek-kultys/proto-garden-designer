/**
 * Which lens a photograph was taken with, if the file says.
 *
 * It decides how much of the horizon the picture covers, and so how far apart
 * two neighbouring photographs belong. Getting it from the file saves asking a
 * question most people cannot answer. A file that does not say — a screenshot,
 * or anything that has been through a messaging app — gives null.
 *
 * Only this one number is read. The rest of what a phone writes down, where the
 * picture was taken included, is never looked at and does not survive the copy
 * the app keeps.
 */
const FOCAL_LENGTH_35MM = 0xa405;
const EXIF_POINTER = 0x8769;

export function focalLength35(bytes: ArrayBuffer): number | null {
  try {
    return search(new DataView(bytes));
  } catch (error) {
    // Reading past the end means the file is cut short or lying about its
    // lengths, which is the same answer as not saying.
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function search(file: DataView): number | null {
  if (file.getUint16(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 4 <= file.byteLength) {
    const marker = file.getUint16(at);
    // Anything that is not a marker, or the start of the picture itself.
    if (marker < 0xff00 || marker === 0xffda) return null;
    const isExif = marker === 0xffe1 && file.getUint32(at + 4) === 0x45786966;
    if (isExif) return fromTiff(file, at + 10);
    at += 2 + file.getUint16(at + 2);
  }
  return null;
}

function fromTiff(file: DataView, start: number): number | null {
  const little = file.getUint16(start) === 0x4949;
  const find = (directory: number, wanted: number): number | null => {
    const entries = file.getUint16(directory, little);
    for (let i = 0; i < entries; i += 1) {
      const entry = directory + 2 + i * 12;
      if (file.getUint16(entry, little) === wanted) return entry + 8;
    }
    return null;
  };
  const pointer = find(start + file.getUint32(start + 4, little), EXIF_POINTER);
  if (pointer === null) return null;
  const value = find(start + file.getUint32(pointer, little), FOCAL_LENGTH_35MM);
  if (value === null) return null;
  const focal = file.getUint16(value, little);
  return focal > 0 ? focal : null;
}
