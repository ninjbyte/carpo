import {
  index,
  windowStart,
  inRange,
  gpDraft,
  sexText,
  author,
  title,
  plateLabel,
  forgetAtlas,
  restoreAtlas,
  installAtlas,
  type Atlas,
  type Plate,
} from "./atlas";
import { duration, gap, draft, type Sex } from "./model";

const el = (id: string) => document.getElementById(id)!;
const control = (id: string) => el(id) as HTMLInputElement;
const text = (id: string, value: string) => {
  el(id).textContent = value;
};
const show = (id: string, on = true) => {
  el(id).hidden = !on;
};
const zoom = el("gpZoom") as HTMLDialogElement;
const canvas = el("canvas") as HTMLCanvasElement;
const bigCase = el("bigCase") as HTMLCanvasElement;
const bigPlate = el("bigPlate") as HTMLImageElement;

let atlas: Atlas | undefined;
let saved = false,
  busy = false,
  ready = false;
type Result = { sex: Sex; model: number; actual: number | null; start: number };
let result: Result | undefined;
let refs: Plate[] = [];
let urls: string[] = [];
let rendering = 0;
let slot = 0,
  magnification = 1;
function choices(id: string, from: number, to: number) {
  const select = el(id) as HTMLSelectElement;
  for (let i = from; i <= to; i++) select.add(new Option(String(i), String(i)));
}
choices("gpYears", 2, 18);
choices("gpMonths", 0, 11);
function chosen() {
  if (control("gpWithhold").checked) return null;
  return (
    Number(control("gpYears").value) * 12 + Number(control("gpMonths").value)
  );
}
function displayGap(n: number | null, label: string) {
  if (!result) return;
  const actual = result.actual;
  show("pair", actual !== null);
  text("gapTitle", label);
  text("delta", actual === null || n === null ? "—" : gap(n - actual));
}
function validate() {
  if (!result) return;
  const n = chosen();
  const allowed = n === null || inRange(result.sex, n);
  const outside = n !== null && (n < refs[0].age || n > refs[2].age);
  const warning = !allowed
    ? "Età fuori dall’intervallo dell’atlante. Controlla i valori o indica che l’età non è stimabile."
    : outside
      ? "Età esterna alle tre tavole. Scorri fino ai riferimenti pertinenti prima di confermare."
      : "";
  show("gpRange", !!warning);
  text("gpRange", warning);
  control("gpYears").disabled = control("gpMonths").disabled = n === null;
  control("gpSeen").disabled = !allowed || !ready || outside;
  control("gpConfirm").disabled =
    control("gpSeen").disabled || !control("gpSeen").checked;
  el("gpRefs")
    .querySelectorAll<HTMLButtonElement>(".ageChoice")
    .forEach((btn, i) => {
      btn.setAttribute("aria-pressed", String(refs[i].age === n));
    });
}
function edit() {
  if (!result) return;
  control("gpSeen").checked = false;
  show("gpControls");
  show("gpAmend", false);
  show("reportBox", false);
  text("draft", "");
  text("reportTitle", "Bozza automatica");
  displayGap(chosen(), "Scarto proposto");
  validate();
}
function choose(n: number) {
  control("gpYears").value = String(Math.floor(n / 12));
  control("gpMonths").value = String(n % 12);
  control("gpWithhold").checked = false;
  edit();
}
for (const name of ["gpYears", "gpMonths", "gpWithhold"])
  el(name).onchange = () => {
    const n = chosen();
    if (
      result &&
      n !== null &&
      inRange(result.sex, n) &&
      (n < refs[0].age || n > refs[2].age)
    ) {
      result.start = windowStart(result.sex, n);
      void render();
    }
    edit();
  };
el("gpSeen").onchange = validate;
el("gpRestore").onclick = () => {
  if (!result) return;
  result.start = windowStart(result.sex, result.model);
  void render();
  choose(result.model);
};
el("gpConfirm").onclick = () => {
  if (!result) return;
  validate();
  if (control("gpConfirm").disabled) return;
  const n = chosen();
  text("draft", gpDraft(result.sex, n, result.actual, atlas?.source));
  text("reportTitle", "Bozza " + title(atlas?.source));
  displayGap(n, "Scarto confermato");
  show("gpControls", false);
  show("reportBox");
  show("gpAmend");
  el("copy").focus({ preventScroll: true });
};
el("gpAmend").onclick = edit;
function release() {
  ++rendering;
  ready = false;
  if (zoom.open) zoom.close();
  clearZoom();
  el("gpRefs").replaceChildren();
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
}
function markReady(withImages: boolean) {
  ready = true;
  show("gpExpand", withImages);
  show("gpConnect", !withImages);
  text(
    "gpAffirm",
    withImages
      ? "Ho confrontato la radiografia con le tavole di " +
          author(atlas?.source).replace(/\.$/, "") +
          "."
      : "Ho eseguito il confronto nel mio atlante di Greulich e Pyle.",
  );
  validate();
}
function ageButton(p: Plate) {
  const btn = document.createElement("button");
  btn.className = "ageChoice";
  btn.dataset.plate = p.id;
  btn.title = "Imposta " + duration(p.age);
  btn.textContent = duration(p.age);
  btn.onclick = () => choose(p.age);
  return btn;
}
async function render() {
  release();
  const generation = rendering;
  if (!result) return;
  const { sex, start } = result;
  const list = index[sex];
  refs = list.slice(start, start + 3);
  control("gpPrev").disabled = start === 0;
  control("gpNext").disabled = start === list.length - 3;
  const hasImages = !!atlas;
  el("gpDesk").classList.toggle("visual", hasImages);
  show("caseLabel", hasImages);
  show("gpExpand", false);
  show("gpConnect", !hasImages);
  control("gpSeen").checked = false;
  text("viewTitle", title(atlas?.source) + " · " + sexText(sex));
  text(
    "gpTip",
    hasImages
      ? "Ingrandisci una tavola o seleziona un’età. Scorri oltre le tre proposte se la maturazione è diversa."
      : "Riferimenti per il libro, 2ª edizione. Usa il tuo atlante o attiva le immagini locali.",
  );
  const images: HTMLImageElement[] = [];
  for (const [i, p] of refs.entries()) {
    const column = document.createElement("div");
    column.className = "gpColumn";
    const label = document.createElement("div");
    label.className = "gpLabel";
    const labelText = plateLabel(p, atlas?.source);
    label.textContent = labelText;
    column.append(label);
    if (atlas) {
      const btn = document.createElement("button");
      btn.className = "plate";
      btn.setAttribute(
        "aria-label",
        "Ingrandisci " + labelText + " · " + duration(p.age),
      );
      const img = new Image();
      img.alt = labelText + " · " + duration(p.age);
      img.draggable = false;
      const url = URL.createObjectURL(atlas.plates.get(p.id)!);
      urls.push(url);
      img.src = url;
      images.push(img);
      btn.append(img);
      btn.onclick = () => expand(i);
      column.append(btn);
    }
    column.append(ageButton(p));
    el("gpRefs").append(column);
  }
  validate();
  try {
    await Promise.all(images.map((image) => image.decode()));
    if (generation === rendering) markReady(hasImages);
  } catch {
    if (generation !== rendering) return;
    text(
      "gpTip",
      "Tavola non leggibile. Ricarica l’atlante o rimuovilo e usa il libro.",
    );
    show("gpConnect");
  }
}
function move(direction: number) {
  if (!result) return;
  result.start =
    direction === 0
      ? windowStart(result.sex, result.model)
      : Math.min(
          index[result.sex].length - 3,
          Math.max(0, result.start + direction),
        );
  void render();
  edit();
}
el("gpPrev").onclick = () => move(-1);
el("gpNext").onclick = () => move(1);
el("gpCenter").onclick = () => move(0);
export function showComparison(sex: Sex, model: number, actual: number | null) {
  result = { sex, model, actual, start: windowStart(sex, model) };
  document.body.classList.add("comparing");
  for (const id of ["gpBar", "gpRefs", "gpTip"]) show(id);
  void render();
  choose(model);
  text("draft", draft(model, actual));
  displayGap(model, "Scarto del modello");
  show("reportBox");
}
export function clearComparison() {
  result = undefined;
  release();
  refs = [];
  document.body.classList.remove("comparing");
  for (const id of ["gpBar", "gpRefs", "gpTip", "caseLabel", "gpAmend"])
    show(id, false);
  el("gpDesk").classList.remove("visual");
  text("viewTitle", "Radiografia");
  text("gpTip", "");
  text("gpRange", "");
  for (const id of ["gpYears", "gpMonths"]) control(id).value = "";
  for (const id of ["gpSeen", "gpWithhold"]) control(id).checked = false;
  control("gpConfirm").disabled = true;
}
function clearZoom() {
  bigCase.width = bigCase.height = 1;
  bigPlate.removeAttribute("src");
  el("gpChoices").replaceChildren();
  text("bigCaption", "");
}
zoom.onclose = () => {
  if (!zoom.open) clearZoom();
};
function resize(scale: number) {
  magnification = Math.min(4, Math.max(1, scale));
  zoom.style.setProperty("--factor", String(magnification));
  text("gpFit", Math.round(magnification * 100) + "%");
  control("gpMinus").disabled = magnification === 1;
  control("gpPlus").disabled = magnification === 4;
}
function switchPlate(i: number) {
  slot = i;
  bigPlate.src = urls[i];
  text(
    "bigCaption",
    plateLabel(refs[i], atlas?.source) + " · " + duration(refs[i].age),
  );
  Array.from(el("gpChoices").children).forEach((button, j) =>
    button.setAttribute("aria-pressed", String(j === i)),
  );
}
function expand(i: number) {
  if (!ready || !atlas || !result) return;
  bigCase.width = canvas.width;
  bigCase.height = canvas.height;
  bigCase.getContext("2d")!.drawImage(canvas, 0, 0);
  el("gpChoices").replaceChildren(
    ...refs.map((p, j) => {
      const btn = document.createElement("button");
      btn.textContent = duration(p.age);
      btn.onclick = () => switchPlate(j);
      return btn;
    }),
  );
  resize(1);
  switchPlate(i);
  zoom.showModal();
}
el("gpExpand").onclick = () => expand(1);
el("caseLabel").onclick = () => expand(1);
el("box").onclick = () => {
  if (result) expand(1);
};
el("gpClose").onclick = () => zoom.close();
el("gpSelect").onclick = () => {
  choose(refs[slot].age);
  zoom.close();
};
el("gpPlus").onclick = () => resize(magnification + 0.5);
el("gpMinus").onclick = () => resize(magnification - 0.5);
el("gpFit").onclick = () => resize(1);
function status(message = "", error = "") {
  text(
    "gpState",
    busy
      ? "Verifica in corso…"
      : atlas
        ? title(atlas.source) + " · 41 tavole attive"
        : "Atlante non collegato",
  );
  text(
    "gpStorage",
    message ||
      (!atlas
        ? "Puoi consultare l’edizione cartacea."
        : saved
          ? "Salvato su questo browser. Le immagini non vengono inviate al sito."
          : "Disponibile solo in questa scheda."),
  );
  show("gpSetup", !atlas);
  show("gpDot", !!atlas);
  show("gpRemove", !!atlas);
  show("gpError", !!error);
  text("gpError", error);
  for (const id of ["gpChoose", "gpRemove", "gpRemember"])
    control(id).disabled = busy;
}
function changed() {
  if (result) {
    void render();
    edit();
  }
}
let channel: BroadcastChannel | undefined;
try {
  channel = new BroadcastChannel("carpo-gp-1");
  channel.onmessage = ({ data }) => {
    if (data === "removed" && saved && !busy) {
      atlas = undefined;
      saved = false;
      changed();
      status();
    }
  };
} catch {
  /* Browser policy may disable cross-tab notification. */
}
async function startup() {
  busy = true;
  status();
  try {
    atlas = await restoreAtlas();
    saved = !!atlas;
    busy = false;
    status();
    if (atlas) changed();
  } catch {
    busy = false;
    status(
      "Archivio locale non disponibile. Puoi attivare il pacchetto per questa sessione.",
    );
  }
}
el("gpConnect").onclick = () => el("atlasButton").click();
el("gpChoose").onclick = () => control("gpFile").click();
el("gpDone").onclick = () => (el("dialog") as HTMLDialogElement).close();
control("gpFile").onchange = async () => {
  const file = control("gpFile").files?.[0];
  control("gpFile").value = "";
  if (!file || busy) return;
  const remember = control("gpRemember").checked;
  busy = true;
  status();
  try {
    const loaded = await installAtlas(file, remember);
    atlas = loaded.pack;
    saved = loaded.saved;
    busy = false;
    changed();
    status(
      "",
      remember && !saved
        ? "Il browser ha impedito il salvataggio. Le tavole sono attive solo in questa scheda."
        : "",
    );
  } catch (err) {
    busy = false;
    status(
      "",
      err instanceof Error ? err.message : "File non leggibile. Riprova.",
    );
  }
};
el("gpRemove").onclick = async () => {
  if (busy) return;
  busy = true;
  status();
  try {
    if (saved) {
      await forgetAtlas();
      channel?.postMessage("removed");
    }
    atlas = undefined;
    saved = false;
    busy = false;
    changed();
    status(
      "Rimosso da questo profilo. Il file originale resta sul dispositivo.",
    );
  } catch {
    busy = false;
    status(
      "",
      "Impossibile rimuovere l’archivio. Controlla le autorizzazioni del browser.",
    );
  }
};
void startup();
