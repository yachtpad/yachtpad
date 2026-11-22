const DB_NAME = "yacht-broker-assistant";
const STORE = "photos";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open photo storage"));
  });
}

function putLocal(id: string, dataUrl: string) {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(dataUrl, id);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error("Could not save the photo"));
        };
      }),
  );
}

/** Save locally for this device, then upload so any signed-in device can load it. Returns the cloud URL when the upload works. */
export async function savePhoto(
  id: string,
  dataUrl: string,
  upload?: (input: { data: { id: string; dataUrl: string } }) => Promise<{ url: string }>,
) {
  await putLocal(id, dataUrl);
  if (!upload) return id;
  try {
    const result = await upload({ data: { id, dataUrl } });
    if (result.url) {
      await putLocal(result.url, dataUrl);
      return result.url;
    }
  } catch {
    // Local copy still works on this device.
  }
  return id;
}

export function loadPhoto(id: string) {
  if (id.startsWith("http://") || id.startsWith("https://")) {
    return Promise.resolve(id);
  }
  return openDb().then(
    (db) =>
      new Promise<string | null>((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const request = tx.objectStore(STORE).get(id);
        request.onsuccess = () => {
          db.close();
          resolve(typeof request.result === "string" ? request.result : null);
        };
        request.onerror = () => {
          db.close();
          reject(request.error ?? new Error("Could not load the photo"));
        };
      }),
  );
}

export function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 1280;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read that photo."));
        return;
      }
      context.drawImage(image, 0, 0, width, height);
      const data = canvas.toDataURL("image/jpeg", 0.72);
      URL.revokeObjectURL(url);
      resolve(data);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that photo."));
    };
    image.src = url;
  });
}
