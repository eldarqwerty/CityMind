/** Two functions over IndexedDB. Every failure means "no local copy", the game continues in memory. */
let opened: Promise<IDBDatabase> | undefined;
const open = () => (opened ??= new Promise((resolve, reject) => {
  const r = indexedDB.open("citymind", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => { opened = undefined; reject(r.error); };
}));
export async function idbGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => { const r = db.transaction("kv").objectStore("kv").get(key); r.onsuccess = () => resolve(r.result as T); r.onerror = () => reject(r.error); });
  } catch { return undefined; }
}
export async function idbSet(key: string, value: unknown): Promise<boolean> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(value, key); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); });
    return true;
  } catch { return false; }
}
