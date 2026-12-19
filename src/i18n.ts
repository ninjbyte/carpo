// Italian interface for the upstream imaging modules.
const messages: Record<string, string> = {
  "processing.cropTooSmall": "Seleziona un’area più ampia.",
  "processing.badReference": "Riferimento non valido. Ricarica la pagina.",
  "processing.emptyHistogram": "Immagine priva di dati.",
  "processing.badDates": "Correggi le date.",
  "processing.birthAfterExam": "La nascita è successiva alla data dell’esame.",
  "processing.tooOld": "Età fuori intervallo.",
  "decode.badSize":
    "Immagine troppo grande o non valida (massimo 24 megapixel).",
  "decode.dicomUnreadable": "DICOM non leggibile. Esporta la schermata in PNG.",
  "decode.dicomMultiframe": "Usa una singola immagine DICOM o PNG.",
  "decode.dicomMonochrome": "Usa un DICOM monocromatico.",
  "decode.dicomChannels": "Il DICOM deve avere un solo canale.",
  "decode.noPixels": "Il DICOM non contiene pixel.",
  "decode.dicomJpegSize": "Dimensioni JPEG non valide.",
  "decode.dicomCompression": "Compressione DICOM non supportata. Usa un PNG.",
  "decode.unknownTransfer": "Sconosciuta",
  "decode.dicomBits": "Profondità DICOM non supportata.",
  "decode.truncated": "Il file è incompleto.",
  "decode.dicomLut": "Scala di grigi DICOM non supportata.",
  "decode.dicomWindow": "Finestra DICOM non supportata.",
  "decode.empty": "L’immagine è priva di contrasto.",
  "decode.tooLarge": "Dimensione massima di 100 MB.",
  "decode.emptyFile": "Il file è vuoto.",
  "decode.tiffEmpty": "TIFF privo di immagini.",
  "decode.tiffPages": "Usa un TIFF a pagina singola.",
  "decode.unknownFormat":
    "Formato non riconosciuto. Prova con un PNG o un JPEG.",
  "decode.failed": "Impossibile leggere l’immagine. Prova un altro file.",
  "worker.noCache":
    "Cache non disponibile. Potrebbe essere necessario scaricare di nuovo i modelli.",
  "worker.downloadFailed":
    "Download interrotto. Verifica la connessione e riprova.",
  "worker.badSize": "Dimensione del modello non valida.",
  "worker.integrity":
    "Verifica di integrità fallita. Riprova con una connessione stabile.",
  "worker.noSpace":
    "Spazio insufficiente per conservare i modelli. Questa analisi può proseguire.",
  "worker.noContrast":
    "Immagine priva di contrasto. Scegli un’altra radiografia.",
  "worker.badOutput": "Il modello ha restituito un valore non valido.",
  "worker.failed": "Analisi non riuscita. Riprova con un browser aggiornato.",
};
export const t = (key: string, _args?: unknown) =>
  messages[key] || "Verifica il file e riprova.";
