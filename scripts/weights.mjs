// Build-time only. The deployed page only requests same-origin static files.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const dir = new URL("../public/models/", import.meta.url);
await mkdir(dir, { recursive: true });
const manifest = JSON.parse(
  await readFile(new URL("../src/manifest.json", import.meta.url)),
);
if (
  manifest.revision !== "2ab81275b84e9f518f04584177221a1d8c1dc1a5" ||
  manifest.models.length !== 3
)
  throw Error("Unexpected release");
for (const [i, entry] of manifest.models.entries()) {
  if (entry.file !== "bone-age-" + i + ".onnx") throw Error("Unexpected file");
  const target = new URL(entry.file, dir);
  let data = await readFile(target).catch(() => null);
  const valid = () =>
    data &&
    data.length === entry.bytes &&
    createHash("sha256").update(data).digest("hex") === entry.sha256;
  if (!valid()) {
    const response = await fetch(
      "https://feliperun.github.io/bone-age/models/" + entry.file,
      { signal: AbortSignal.timeout(180000) },
    );
    if (!response.ok) throw Error("Model unavailable " + response.status);
    data = Buffer.from(await response.arrayBuffer());
    if (!valid()) throw Error("Checksum failed " + entry.file);
    await writeFile(target, data);
  }
  console.log("Verified", entry.file);
}
