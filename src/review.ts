import type { Sex } from "./model";

// Public, fixed instructions only. No case fields may enter this URL.
export const REVIEW_PROMPT = `Revisione indipendente per ricerca, non diagnostica. Attendi la radiografia prima di rispondere. Usa solo il sesso riportato nella fascia superiore. Se manca o è ambiguo, chiedi conferma. Ignora eventuali altre scritte. Non dedurre l’età cronologica.

Valuta l’età ossea della mano e del polso sinistri con criteri di Greulich–Pyle. Verifica proiezione PA, copertura e qualità. Esamina la larghezza e la forma delle epifisi di falangi e metacarpi rispetto alle metafisi, distinguendo il capping dalla fusione. Controlla le fisi distali di radio e ulna, distinguendo rime aperte e cicatrici. Nei più piccoli valuta anche i nuclei carpali, in pubertà il sesamoide del pollice e la sequenza di fusione. Confronta gli stadi vicini per il sesso indicato. Pesa l’intera mano, segnala discordanza tra regioni e non basarti su un solo reperto. Non dichiarare un confronto con tavole che non hai consultato.

Rispondi in italiano con una breve bozza da verificare, una stima orientativa o un intervallo in anni e mesi, poi 2–3 osservazioni specifiche verificabili con sede, morfologia e significato. Indica l’alternativa più vicina e i limiti. Se qualità, discordanza, anomalie o maturità completa non consentono una stima affidabile, astieniti dal dare un numero. Non formulare diagnosi o giudizi di normalità.`;
export const REVIEW_URL =
  "https://chatgpt.com/?prompt=" + encodeURIComponent(REVIEW_PROMPT);

export function sexLabel(s: Sex) {
  if (s !== "female" && s !== "male") throw Error("Sesso non specificato");
  return s === "female" ? "FEMMINILE (F)" : "MASCHILE (M)";
}

// Only the displayed pixels and a newly drawn margin are copied.
// Source file metadata, dates and model results are never passed in.
export function reviewCanvas(source: HTMLCanvasElement, sex: Sex) {
  const title = "SESSO   " + sexLabel(sex);
  const out = document.createElement("canvas");
  const size = Math.max(17, Math.min(80, Math.round(source.width / 28)));
  const margin = Math.ceil(1.9 * size);
  out.width = Math.max(290, source.width);
  out.height = source.height + margin;
  const g = out.getContext("2d");
  if (!g) throw Error("Impossibile creare l’immagine.");
  g.fillStyle = "#000";
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(source, Math.floor((out.width - source.width) / 2), margin);
  g.fillStyle = "#15353c";
  g.fillRect(0, 0, out.width, margin);
  g.fillStyle = "#fff";
  g.font = "bold " + size + "px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(title, out.width / 2, margin / 2, out.width - 20);
  return out;
}

export function asPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((ok, no) =>
    canvas.toBlob(
      (b) => (b ? ok(b) : no(new Error("PNG non disponibile."))),
      "image/png",
    ),
  );
}
