import { duration, type Sex } from "./model";

// Second edition, in standard order. The public app has an index only.
const months = {
  male: [
    32, 36, 42, 48, 54, 60, 72, 84, 96, 108, 120, 132, 138, 150, 156, 162, 168,
    180, 186, 192, 204, 216,
  ],
  female: [
    30, 36, 42, 50, 60, 69, 82, 94, 106, 120, 132, 144, 156, 162, 168, 180, 192,
    204, 216,
  ],
};
export const sexText = (sex: Sex) =>
  sex === "male" ? "maschile" : "femminile";
function standards(sex: Sex) {
  return months[sex].map((age, i) => ({
    id: (sex === "male" ? "M" : "F") + String(i + 9).padStart(2, "0"),
    age,
    page: (sex === "male" ? 79 : 143) + 2 * i,
  }));
}
export const index = { male: standards("male"), female: standards("female") };
export type Plate = (typeof index.male)[number];

export function windowStart(sex: Sex, n: number) {
  const list = index[sex];
  const distance = (p: Plate) => Math.abs(p.age - Math.round(n));
  const closest = list.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
  return Math.max(0, Math.min(list.indexOf(closest) - 1, list.length - 3));
}
export function inRange(sex: Sex, n: number) {
  return (
    Number.isInteger(n) && n >= index[sex][0].age && n <= index[sex].at(-1)!.age
  );
}
export type Source = "gp" | "gaskin";
export const author = (source: Source = "gp") =>
  source === "gp" ? "Greulich e Pyle" : "Gaskin et al.";
export const title = (source: Source = "gp") =>
  source === "gp" ? "Greulich–Pyle" : "Gaskin";
export function plateLabel(p: Plate, source: Source = "gp") {
  if (source === "gp") return p.id + " · p. " + p.page;
  const [sex, i] = [p.id[0], Number(p.id.slice(1)) - 9];
  return sex + " · p. " + ((sex === "M" ? 31 : 95) + 2 * i);
}
export function gpDraft(
  sex: Sex,
  n: number | null,
  age: number | null,
  source: Source = "gp",
) {
  if (n !== null && !inRange(sex, n))
    throw Error("Età fuori dai riferimenti disponibili.");
  let s =
    "Al confronto con le tavole dell’atlante di " +
    author(source) +
    " per il sesso " +
    sexText(sex) +
    ", ";
  if (n === null) {
    return (
      s +
      "non è possibile stimare con sufficiente attendibilità l’età ossea della mano e del polso sinistri." +
      (age === null
        ? ""
        : " Età cronologica alla data dell’esame di " + duration(age) + ".")
    );
  }
  s +=
    "la maturazione scheletrica della mano e del polso sinistri corrisponde a un’età ossea di circa " +
    duration(n);
  if (age !== null) {
    const d = n - age;
    s +=
      d === 0
        ? ", corrispondente all’età cronologica"
        : ", " +
          (d > 0 ? "superiore" : "inferiore") +
          " di " +
          Math.abs(d) +
          (Math.abs(d) === 1 ? " mese" : " mesi") +
          " all’età cronologica di " +
          duration(age);
  }
  return s + ".";
}

const sources = [
  {
    id: "gp",
    size: 19412665,
    magic: "CarpoGP1",
    mime: "image/png",
    fingerprint:
      "c52a44b4b20ffc054bb0fab89cfd0311affbe82336f738816c07578bce0d9957",
  },
  {
    id: "gaskin",
    size: 4793167,
    magic: "CarpoGA1",
    mime: "image/jpeg",
    fingerprint:
      "ee850fcac681e6b533b2ec55eacff2c1c503f8229a8021d33cdf6250a713e629",
  },
] as const;
export type Atlas = { source: Source; plates: Map<string, Blob> };

export async function decodeAtlas(file: Blob): Promise<Atlas> {
  const invalid = new Error(
    "Atlante non riconosciuto o incompleto. Scegli un file .carpo originale.",
  );
  const source =
    file instanceof Blob && sources.find((s) => s.size === file.size);
  if (!source) throw invalid;
  const data = await file.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  if (
    Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("") !==
    source.fingerprint
  )
    throw invalid;
  // Make an immutable snapshot. The user may move or delete the original.
  const archive = new Blob([data]);
  const view = new DataView(data),
    decoder = new TextDecoder();
  const read = (pos: number, n: number) =>
    decoder.decode(new Uint8Array(data, pos, n));
  const plates = new Map<string, Blob>();
  if (read(0, 8) !== source.magic) throw invalid;
  let pos = 8;
  for (const p of [...index.male, ...index.female]) {
    if (read(pos, 3) !== p.id || view.getUint8(pos + 3) !== p.age)
      throw invalid;
    const length = view.getUint32(pos + 4);
    pos += 8;
    plates.set(p.id, archive.slice(pos, pos + length, source.mime));
    pos += length;
  }
  if (pos !== file.size) throw invalid;
  return { source: source.id, plates };
}

// A single, verified reference archive. Never put an exam into this store.
function storage(action: "read" | "remove" | "save", archive?: Blob) {
  return new Promise<Blob | undefined>((resolve, reject) => {
    const db = indexedDB.open("carpo-gp-1", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("atlas");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const connection = db.result;
      try {
        const tx = connection.transaction(
          "atlas",
          action === "read" ? "readonly" : "readwrite",
        );
        const table = tx.objectStore("atlas");
        const request =
          action === "read"
            ? table.get("gp")
            : action === "remove"
              ? table.delete("gp")
              : table.put(archive!, "gp");
        tx.oncomplete = () =>
          resolve(action === "read" ? request.result : undefined);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        connection.close();
      }
    };
  });
}
export async function restoreAtlas() {
  const file = await storage("read");
  return file ? decodeAtlas(file) : undefined;
}
export async function installAtlas(file: File, remember: boolean) {
  if (!sources.some((s) => s.size === file.size))
    throw Error(
      "Scegli un file .carpo originale, non un PDF o una radiografia.",
    );
  const frozen = new Blob([await file.arrayBuffer()]);
  const pack = await decodeAtlas(frozen);
  if (!remember) return { pack, saved: false };
  try {
    await storage("save", frozen);
    return { pack, saved: true };
  } catch {
    return { pack, saved: false };
  }
}
export const forgetAtlas = () => storage("remove");
