import { icons } from "./icons";
import { clearComparison, showComparison } from "./comparison";
import { decodeFile } from "./decode";
import {
  rotateClockwise,
  cropPixels,
  validateCrop,
  trimSidebars,
} from "./processing";
import {
  todayRome,
  completed,
  dateISO,
  displayDate,
  duration,
  quickDetails,
  type Sex,
} from "./model";
import type { GrayImage } from "./types";
import ModelWorker from "./inference.worker?worker";
import { REVIEW_PROMPT, REVIEW_URL, asPng, reviewCanvas } from "./review";
let reviewSex: Sex | undefined;
let reviewGeneration = 0;
icons();
const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const text = (id: string, t: string) => {
  el(id).textContent = t;
};
const show = (id: string, on = true) => {
  el(id).hidden = !on;
};
const dob = input("dob"),
  exam = input("exam"),
  form = el("form") as HTMLFormElement;
const canvas = el("canvas") as HTMLCanvasElement,
  ctx = canvas.getContext("2d")!;
const dialog = el("dialog") as HTMLDialogElement;
const sex = () =>
  form.querySelector<HTMLInputElement>("input[name=sex]:checked")?.value as
    Sex | undefined;
const setSex = (s: Sex) => {
  form.querySelector<HTMLInputElement>('input[value="' + s + '"]')!.checked =
    true;
};
const base = new URL("./", document.baseURI).href;
let image: GrayImage | undefined, original: GrayImage | undefined;
let reading = false,
  ticket = 0,
  crop = false,
  session: Worker | undefined,
  loaded = false;
let timer = 0,
  jobTimer = 0;
let assumed = true;
function say(t: string) {
  text("toast", t);
  show("toast");
  clearTimeout(timer);
  timer = window.setTimeout(() => show("toast", false), 3600);
}
function warn(t = "") {
  text("alert", t);
  show("alert", !!t);
}
function fail(e: unknown) {
  warn(e instanceof Error ? e.message : "Errore. Riprova.");
}
function defaultExam() {
  assumed = true;
  exam.value = todayRome();
  exam.max = exam.value;
}
function dates() {
  const e = dateISO(exam.value);
  if (e > todayRome()) throw Error("La data dell’esame è futura.");
  const age = dob.value.trim() ? completed(dob.value, e) : null;
  if (age !== null && (age < 36 || age >= 216))
    throw Error(
      "Età fuori dall’intervallo di ricerca (3–17 anni). Controlla le date.",
    );
  return age;
}
function chrono() {
  text("today", exam.value === todayRome() ? "Oggi" : "Usa oggi");
  try {
    const a = dates();
    text("chrono", a === null ? "—" : duration(a));
  } catch {
    text("chrono", "—");
  }
}
function hideResult() {
  clearComparison();
  show("formCard");
  show("result", false);
  for (const id of [
    "summary",
    "bone",
    "actual",
    "delta",
    "draft",
    "folds",
    "prompt",
    "copyNote",
  ])
    text(id, "");
  resetReview();
}
function end() {
  clearTimeout(jobTimer);
  session?.terminate();
  session = undefined;
  show("form");
  show("loading", false);
  el("prepare").toggleAttribute("disabled", false);
  el("preview").classList.remove("busy");
}
function fullReset() {
  ++ticket;
  reading = false;
  end();
  warn();
  hideResult();
  form.reset();
  defaultExam();
  chrono();
  image = original = undefined;
  canvas.width = canvas.height = 1;
  show("preview", false);
  show("drop");
  show("toast", false);
  text("format", "Mano sinistra · PA");
  el("drop").classList.remove("over");
  input("file").value = "";
  setCrop(false);
  if (dialog.open) dialog.close();
}
function setCrop(on: boolean) {
  crop = on;
  start = undefined;
  el("crop").setAttribute("aria-pressed", String(on));
  canvas.classList.toggle("cropping", on);
  show("selection", false);
  text(
    "tip",
    on
      ? "Trascina un rettangolo attorno a mano e polso. Esc per annullare."
      : image
        ? "Controlla il pollice a destra, le dita in alto e il polso completo."
        : "Includi tutte le dita, il carpo e il polso. Escludi nomi e intestazioni.",
  );
}
function draw(img: GrayImage) {
  image = img;
  hideResult();
  warn();
  setCrop(false);
  show("drop", false);
  show("preview");
  const { pixels, width, height } = img;
  canvas.width = width;
  canvas.height = height;
  const data = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.length; i++) {
    data.data[4 * i] = data.data[4 * i + 1] = data.data[4 * i + 2] = pixels[i];
    data.data[4 * i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  text("format", width + " × " + height + " px");
}
async function load(file: File) {
  if (session || reading) return;
  if (image) fullReset();
  const own = ++ticket;
  reading = true;
  warn();
  text("format", "Apertura…");
  try {
    const img = await decodeFile(file);
    if (own !== ticket) return;
    if (img.width < 128 || img.height < 128)
      throw Error("Risoluzione insufficiente. Usa un’immagine più grande.");
    original = img;
    const displayed = trimSidebars(img);
    draw(displayed);
    if (displayed !== img)
      text(
        "tip",
        "Bande laterali nere rimosse. Controlla tutta la mano e il polso. Usa Ripristina per vedere l’originale.",
      );
    if (img.format === "DICOM") {
      if (img.sex) setSex(img.sex);
      if (img.dob) dob.value = displayDate(img.dob);
      if (img.examDate) {
        exam.value = img.examDate;
        assumed = false;
      }
      say("DICOM aperto. Verifica i dati e l’orientamento.");
    }
    chrono();
  } catch (e) {
    if (own === ticket) {
      fail(e);
      text("format", "Mano sinistra · PA");
    }
  } finally {
    if (own === ticket) reading = false;
  }
}
function selectFile() {
  if (!session && !reading) input("file").click();
}
input("file").onchange = () => {
  const f = input("file").files?.[0];
  input("file").value = "";
  if (f) void load(f);
};
el("replace").onclick = selectFile;
el("drop").onclick = selectFile;
el("drop").onkeydown = (e) => {
  if (e.target === el("drop") && ["Enter", " "].includes(e.key)) {
    e.preventDefault();
    selectFile();
  }
};
el("brand").onclick = (e) => {
  e.preventDefault();
  window.scrollTo(0, 0);
};
if (navigator.platform.includes("Mac")) text("mod", "⌘");
document.addEventListener("paste", (e) => {
  if (document.querySelector("dialog[open]") || session || !e.clipboardData)
    return;
  const files = Array.from(e.clipboardData.files);
  if (files.length) {
    e.preventDefault();
    if (files.length !== 1) {
      warn("Incolla una sola immagine alla volta.");
      return;
    }
    void load(files[0]);
    return;
  }
  try {
    if (!el("result").hidden) return;
    const raw = e.clipboardData.getData("text/plain");
    const parsed = quickDetails(raw);
    if (parsed) {
      e.preventDefault();
      dob.value = parsed.birth;
      setSex(parsed.sex);
      warn();
      chrono();
      say("Sesso e data di nascita inseriti.");
    } else if (e.target === dob) {
      e.preventDefault();
      dob.value = displayDate(dateISO(raw));
      warn();
      chrono();
    }
  } catch (err) {
    e.preventDefault();
    dob.value = "";
    chrono();
    fail(err);
  }
});
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (!dialog.open) el("drop").classList.add("over");
});
window.addEventListener("dragleave", () => el("drop").classList.remove("over"));
window.addEventListener("drop", (e) => {
  e.preventDefault();
  el("drop").classList.remove("over");
  if (document.querySelector("dialog[open]")) return;
  const f = e.dataTransfer?.files;
  if (f?.length === 1) void load(f[0]);
  else warn("Trascina una sola radiografia.");
});
el("reset").onclick = () => {
  fullReset();
  window.scrollTo(0, 0);
};
el("today").onclick = () => {
  defaultExam();
  chrono();
  warn();
};
exam.oninput = () => {
  assumed = false;
  chrono();
  warn();
};
dob.onblur = () => {
  try {
    if (dob.value) dob.value = displayDate(dateISO(dob.value));
  } catch {}
  chrono();
};
form.oninput = () => {
  chrono();
  warn();
};
el("cancel").onclick = () => {
  end();
  say("Operazione annullata.");
};
el("edit").onclick = () => {
  hideResult();
  chrono();
};
el("rotate").onclick = () => {
  if (image && !session) draw(rotateClockwise(image));
};
el("invert").onclick = () => {
  if (image && !session)
    draw({ ...image, pixels: image.pixels.map((x) => 255 - x) });
};
el("restore").onclick = () => {
  if (original && !session) draw(original);
};
el("crop").onclick = () => {
  if (!session && image) {
    hideResult();
    setCrop(!crop);
  }
};
let start: { x: number; y: number } | undefined;
function pointer(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  return {
    x: Math.min(r.width, Math.max(0, e.clientX - r.left)),
    y: Math.min(r.height, Math.max(0, e.clientY - r.top)),
  };
}
canvas.onpointerdown = (e) => {
  if (!crop || session || !e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  start = pointer(e);
};
canvas.onpointermove = (e) => {
  if (!start || !e.isPrimary) return;
  const { x, y } = pointer(e);
  const r = canvas.getBoundingClientRect(),
    parent = el("box").getBoundingClientRect();
  Object.assign(el("selection").style, {
    left: r.left - parent.left + Math.min(start.x, x) + "px",
    top: r.top - parent.top + Math.min(start.y, y) + "px",
    width: Math.abs(start.x - x) + "px",
    height: Math.abs(start.y - y) + "px",
  });
  show("selection");
};
canvas.onpointercancel = () => setCrop(false);
canvas.onpointerup = (e) => {
  if (!start || !image || !e.isPrimary) return;
  const { x, y } = pointer(e),
    r = canvas.getBoundingClientRect();
  const X = (x: number) => Math.round((x * canvas.width) / r.width),
    Y = (y: number) => Math.round((y * canvas.height) / r.height);
  const area = {
    x0: X(Math.min(x, start.x)),
    x1: X(Math.max(x, start.x)),
    y0: Y(Math.min(y, start.y)),
    y1: Y(Math.max(y, start.y)),
  };
  setCrop(false);
  if (
    !validateCrop(area, image.width, image.height) ||
    Math.min(area.x1 - area.x0, area.y1 - area.y0) < 128
  ) {
    warn("Ritaglio troppo piccolo. Includi tutta la mano e il polso.");
    return;
  }
  draw({ ...image, ...cropPixels(image, area) });
};
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "Escape" && crop) setCrop(false);
  if (
    e.key === "Enter" &&
    !session &&
    image &&
    el("result").hidden &&
    !(e.target instanceof HTMLButtonElement) &&
    e.target !== exam
  ) {
    e.preventDefault();
    form.requestSubmit();
  }
});
function startJob(prepare = false) {
  warn();
  if (session || reading) return;
  const s = sex();
  let age: number | null = null;
  if (!prepare) {
    if (!image) {
      warn("Incolla o apri una radiografia della mano sinistra.");
      return;
    }
    if (crop) {
      warn("Completa il ritaglio o premi Esc.");
      return;
    }
    if (!s) {
      warn("Seleziona il sesso di riferimento per il modello.");
      return;
    }
    try {
      age = dates();
    } catch (e) {
      fail(e);
      return;
    }
    if (image.pixels.every((x) => x === image!.pixels[0])) {
      warn("L’immagine è priva di contrasto.");
      return;
    }
  }
  if (!window.isSecureContext || !window.Worker || !window.WebAssembly) {
    warn("Occorre un browser aggiornato con WebAssembly e connessione HTTPS.");
    return;
  }
  const info = prepare
    ? ""
    : (s === "male" ? "Maschio" : "Femmina") +
      " · " +
      displayDate(exam.value) +
      (assumed ? " (oggi)" : "");
  if (dialog.open) dialog.close();
  hideResult();
  show("form", false);
  show("loading");
  el("preview").classList.add("busy");
  input("prepare").disabled = true;
  const bar = el("bar") as HTMLProgressElement;
  bar.value = 0;
  text("stage", prepare ? "Preparazione modelli…" : "Avvio dell’analisi…");
  text("detail", "Verifica dei file sul dispositivo.");
  try {
    const w = new ModelWorker();
    session = w;
    function timeout() {
      clearTimeout(jobTimer);
      jobTimer = window.setTimeout(() => {
        end();
        warn(
          "Operazione interrotta. Verifica la connessione e la memoria disponibile.",
        );
      }, 210000);
    }
    timeout();
    w.onerror = () => {
      if (session === w) {
        end();
        warn(
          "Impossibile avviare il calcolo locale. Verifica le impostazioni del browser.",
        );
      }
    };
    w.onmessage = ({ data: r }) => {
      if (session !== w) return;
      timeout();
      if (r.type === "progress") {
        const step =
          r.stage === "compute"
            ? "Analisi"
            : r.stage === "download"
              ? "Download"
              : "Verifica";
        text("stage", step + " · modello " + (r.fold + 1) + " di 3");
        bar.value =
          (100 *
            (r.fold +
              (r.stage === "done"
                ? 1
                : r.stage === "compute"
                  ? 0.9
                  : r.fraction * 0.82))) /
          3;
        text(
          "detail",
          r.stage === "download"
            ? "Circa " +
                Math.round((r.fold + r.fraction) * 113.4) +
                " MB su 340 MB. Il primo utilizzo può richiedere qualche minuto."
            : "Calcolo locale. Mantieni aperta questa pagina.",
        );
        return;
      }
      if (r.type === "notice") {
        say(r.message);
        return;
      }
      end();
      if (r.type === "error") {
        warn(
          /^(Verifica|Download|Dimensione|Il modello|Immagine|Analisi|Seleziona|Riferimento)/.test(
            r.message,
          )
            ? r.message
            : "Analisi non riuscita. Verifica spazio, memoria e permessi del browser.",
        );
        return;
      }
      loaded = true;
      text("modelHint", "Tre modelli verificati · calcolo nel browser.");
      if (prepare) {
        say("Modelli verificati. Pronto per la prima radiografia.");
        return;
      }
      if (
        !s ||
        r.type !== "result" ||
        r.folds.length !== 3 ||
        !Number.isFinite(r.months)
      ) {
        warn("Risultato non disponibile.");
        return;
      }
      show("formCard", false);
      show("result");
      const n = Math.round(r.months);
      text("summary", info);
      text("bone", duration(n));
      show("pair", age !== null);
      if (age !== null) {
        text("actual", duration(age));
      }
      showComparison(s, n, age);
      reviewSex = s;
      text("prompt", REVIEW_PROMPT);
      const num = (x: number) => x.toFixed(1).replace(".", ",");
      text(
        "folds",
        "Stime in mesi: " +
          r.folds.map(num).join(" · ") +
          ". Media " +
          num(r.months) +
          " mesi. Tempo " +
          num(r.seconds) +
          " s, incluso l’eventuale download. La dispersione non è un intervallo di confidenza. Verifica le fisi e i segni di maturità sull’originale.",
      );
      el("gpBar").closest("section")?.scrollIntoView({ block: "start" });
    };
    w.postMessage(
      prepare
        ? { mode: "prepare", base }
        : {
            mode: "infer",
            base,
            sex: s,
            image: {
              pixels: image!.pixels,
              width: image!.width,
              height: image!.height,
            },
            crop: { x0: 0, y0: 0, x1: image!.width, y1: image!.height },
          },
    );
  } catch {
    end();
    warn("Impossibile avviare il calcolo su questo dispositivo.");
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  startJob();
};
el("prepare").onclick = () => startJob(true);
function openPanel(id: string, title: string) {
  for (const panel of ["guide", "privacy", "credits", "atlas"])
    show(panel + "Panel", id === panel);
  text("modalTitle", title);

  dialog.showModal();
  dialog.scrollTop = 0;
}
el("privacy").onclick = () => openPanel("privacy", "Dati e riservatezza");
el("help").onclick = () => openPanel("guide", "Come usare Carpo");
el("atlasButton").onclick = () => openPanel("atlas", "Atlante di riferimento");
el("credits").onclick = () => openPanel("credits", "Modello e licenze");

el("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      dialog.close();
  }
};
async function copyText(id: string) {
  show("openReview", false);
  text("copyNote", "");
  const src = el(id);
  try {
    await navigator.clipboard.writeText(src.textContent || "");
    if (id === "prompt")
      text("copyNote", "Richiesta copiata. Incollala nella chat.");
    else say("Bozza copiata negli appunti.");
  } catch {
    src.closest("details")?.setAttribute("open", "");
    const range = document.createRange();
    range.selectNodeContents(src);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    const msg = "Copia manualmente il testo selezionato con Ctrl+C.";
    if (id === "prompt") text("copyNote", msg);
    else say(msg);
  }
}
el("copy").onclick = () => void copyText("draft");
el("copyPrompt").onclick = () => void copyText("prompt");
function resetReview() {
  ++reviewGeneration;
  reviewSex = undefined;
  input("checked").checked = false;
  input("review").disabled = true;
  input("copyImage").disabled = true;
  show("openReview", false);
  for (const node of el("result").querySelectorAll("details"))
    node.open = false;
}
const shortcut = navigator.platform.includes("Mac") ? "⌘V" : "Ctrl+V";
text("pasteKey", shortcut);
(el("openReview") as HTMLAnchorElement).href = REVIEW_URL;
input("checked").onchange = () => {
  ++reviewGeneration;
  show("openReview", false);
  text("copyNote", "");
  const allowed = !!reviewSex && input("checked").checked;
  input("copyImage").disabled = !allowed;
  input("review").disabled = !allowed;
};
async function prepareReview(openChat: boolean) {
  if (
    !reviewSex ||
    !image ||
    !input("checked").checked ||
    !el("formCard").hidden ||
    session
  )
    return;
  const generation = ++reviewGeneration;
  const current = () =>
    generation === reviewGeneration && input("checked").checked;
  input("copyImage").disabled = true;
  input("review").disabled = true;
  show("openReview", false);
  text("copyNote", "Preparazione dell’immagine…");
  try {
    // Do not open a new chat on clipboard failure. Otherwise a past case
    // might be pasted inadvertently. No remote request precedes the copy.
    const png = asPng(reviewCanvas(canvas, reviewSex));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    if (!current()) return;
    text(
      "copyNote",
      "Immagine copiata. Incollala con " +
        shortcut +
        " e verifica la fascia con il sesso.",
    );
  } catch {
    if (current()) {
      text(
        "copyNote",
        "Copia non riuscita. Non incollare gli appunti precedenti. Verifica i permessi o usa la procedura manuale con una cattura anonima e indica il sesso.",
      );
      (el("manual") as HTMLDetailsElement).open = true;
    }
    return;
  } finally {
    if (current()) {
      input("copyImage").disabled = false;
      input("review").disabled = false;
    }
  }
  if (openChat && current()) {
    const fallback = () => {
      show("openReview");
      text(
        "copyNote",
        "Immagine copiata. Quando sei online apri il collegamento e incollala con " +
          shortcut +
          ".",
      );
    };
    if (!navigator.onLine) {
      fallback();
      return;
    }
    // Check whether the browser allows opening the new tab before navigating.
    // The destination is constant and never contains any field from this case.
    let tab: Window | null = null;
    try {
      tab = window.open("about:blank", "_blank");
      if (!tab) {
        fallback();
        return;
      }
      tab.opener = null;
      tab.location.replace(REVIEW_URL);
    } catch {
      tab?.close();
      fallback();
    }
  }
}
el("review").onclick = () => void prepareReview(true);
el("copyImage").onclick = () => void prepareReview(false);
fullReset();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    exam.max = todayRome();
    if (assumed && !session && el("result").hidden && !image) {
      defaultExam();
      chrono();
    }
  }
});
window.addEventListener("pagehide", fullReset);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("sw.js", base)).catch(() => {
    if (!loaded)
      text(
        "modelHint",
        "Cache offline non disponibile. Serve una connessione per il primo calcolo (340 MB).",
      );
  });
}
