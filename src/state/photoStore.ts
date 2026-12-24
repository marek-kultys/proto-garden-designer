/**
 * Where the photographs themselves are kept: this browser, and nowhere else.
 *
 * Saved designs live in `localStorage`, which holds about five megabytes for
 * the whole app. Four photographs would take half of it, and the third garden
 * with photographs would be the one that could not be saved. The browser's
 * larger store has room for hundreds, so photographs go there and a saved design
 * only names them.
 *
 * A photograph is written the moment it is added, before the design is ever
 * saved, which is what lets saving stay a single step that works or does not.
 * The price is that photographs added and then abandoned pile up, so ones no
 * design has named for a week are cleared out when the app starts.
 *
 * Some places the app runs refuse the store. Photographs then last as long as
 * the tab, `kept` is false so that the panel can say so, and an exported file
 * still carries them.
 */
const DATABASE = 'garden-designer-photos';
const TABLE = 'photos';
const ABANDONED_AFTER = 7 * 24 * 60 * 60 * 1000;

interface Row {
  image: Blob;
  /** Milliseconds since 1970. */
  addedAt: number;
}

const inMemory = new Map<string, Blob>();
let opening: Promise<IDBDatabase | null> | null = null;

function database(): Promise<IDBDatabase | null> {
  opening ??= new Promise((done) => {
    try {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(TABLE);
      request.onsuccess = () => done(request.result);
      request.onerror = () => done(null);
      request.onblocked = () => done(null);
    } catch {
      // Not merely empty but absent or forbidden, which throws on being touched.
      done(null);
    }
  });
  return opening;
}

/** One request against the store; null for any reason it could not be done. */
async function ask<T>(
  mode: IDBTransactionMode,
  request: (table: IDBObjectStore) => IDBRequest<T>,
): Promise<{ value: T } | null> {
  const db = await database();
  if (db === null) return null;
  return new Promise((done) => {
    try {
      const work = db.transaction(TABLE, mode);
      const asked = request(work.objectStore(TABLE));
      // Finished means the whole transaction, not the request: a write that
      // runs out of room succeeds first and is taken back afterwards.
      work.oncomplete = () => done({ value: asked.result });
      work.onerror = () => done(null);
      work.onabort = () => done(null);
    } catch {
      done(null);
    }
  });
}

export async function keepPhoto(image: Blob): Promise<{ id: string; kept: boolean }> {
  const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e12).toString(36)}`;
  inMemory.set(id, image);
  const row: Row = { image, addedAt: Date.now() };
  const written = await ask('readwrite', (table) => table.put(row, id));
  return { id, kept: written !== null };
}

export async function readPhoto(id: string): Promise<Blob | null> {
  const held = inMemory.get(id);
  if (held !== undefined) return held;
  const found = await ask<unknown>('readonly', (table) => table.get(id));
  const row = found?.value as Partial<Row> | undefined;
  if (!(row?.image instanceof Blob)) return null;
  inMemory.set(id, row.image);
  return row.image;
}

/** Whether a photograph will still be here after the tab is closed. */
export async function isKept(id: string): Promise<boolean> {
  const found = await ask('readonly', (table) => table.count(id));
  return found !== null && found.value > 0;
}

/** Clear out photographs that no design names and nobody is about to save. */
export async function clearAbandoned(named: Set<string>, now = Date.now()): Promise<void> {
  const keys = await ask('readonly', (table) => table.getAllKeys());
  for (const key of keys?.value ?? []) {
    if (typeof key !== 'string' || named.has(key) || inMemory.has(key)) continue;
    const found = await ask<unknown>('readonly', (table) => table.get(key));
    const row = found?.value as Partial<Row> | undefined;
    if (now - (row?.addedAt ?? 0) < ABANDONED_AFTER) continue;
    await ask('readwrite', (table) => table.delete(key));
  }
}

// ------------------------------------------------------------ to and from text

/** A photograph as text, for an exported design. */
export async function photoToText(image: Blob): Promise<string> {
  const bytes = new Uint8Array(await image.arrayBuffer());
  let binary = '';
  // In pieces: spreading a whole photograph into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 32_768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  }
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** Back again, or null for text that is not a photograph this app wrote. */
export function photoFromText(text: string): Blob | null {
  const prefix = 'data:image/jpeg;base64,';
  if (!text.startsWith(prefix)) return null;
  try {
    const binary = atob(text.slice(prefix.length));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    return new Blob([bytes], { type: 'image/jpeg' });
  } catch {
    return null;
  }
}
