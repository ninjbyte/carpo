# Carpo

[Apri Carpo](https://ninjbyte.github.io/carpo/) · Stima sperimentale dell’età ossea su una singola radiografia della mano sinistra. Interfaccia italiana, senza registrazione. **Solo per ricerca. Non validato per decisioni cliniche.**

## Uso

1. Apri la pagina in un browser desktop aggiornato. Al primo utilizzo servono circa 340 MB per i modelli, più il programma. In Guida puoi preparare i modelli senza aprire un esame.
2. Incolla una radiografia PA della mano sinistra priva di dati identificativi. In alternativa trascina un PNG o un JPEG, o apri un DICOM compatibile. Controlla orientamento e campo. Il programma non rileva da solo lateralità, maturità completa, patologie o contenuto non pertinente.
3. Seleziona il sesso e verifica la data dell’esame. Se non indicata, viene proposto oggi a Roma. Per l’età cronologica inserisci la nascita, anche incollando `F, 14/03/2014`. Quando è nota, l’età cronologica ammessa è di 3–17 anni.
4. Seleziona **Calcola età ossea**. Verifica sull’originale ogni stima prima di copiare la bozza. Usa **Nuovo esame** per azzerare l’immagine e i dati.

L’analisi usa ONNX Runtime Web nel browser. Nessun caricamento di immagini da parte dell’applicazione. Le normali richieste per ottenere la pagina, il software e i pesi sono visibili al gestore del sito. La cache contiene solo risorse pubbliche. L’uso offline dipende dalla disponibilità della cache e dalle politiche del dispositivo. ## Seconda lettura facoltativa

Verifica che i pixel siano privi di identificativi e che il tuo ente autorizzi il servizio. Spunta la conferma e scegli **Verifica con ChatGPT**. La pagina prepara un PNG del ritaglio con il sesso in una fascia esterna, lo copia e apre ChatGPT con un testo generico. Incolla con Ctrl+V (⌘V su Mac), controlla l’immagine e le istruzioni, poi decidi se inviare. Incollare l’immagine in una chat può già trasferirla al servizio.

Il collegamento non contiene l’immagine, il sesso, le date o la stima. Il testo precompilato dipende dall’interfaccia di ChatGPT. Se manca o se preferisci un’altra chat, usa **Altre chat o apertura manuale**. Le scritte nella radiografia restano visibili. Il contenuto copiato resta negli appunti del dispositivo. L’accesso a una chat esterna dipende dal tuo account e dalle regole del tuo ente. Non inviare dati identificativi. La richiesta non attiva un plugin privato e non fornisce un atlante. Le risposte possono essere inesatte e non vanno usate per decisioni cliniche.

## Source and build

Italian adaptation of [feliperun/bone-age](https://github.com/feliperun/bone-age/tree/625898a826e5db8bba0978c06f1aff43e7995448/web). It reuses the upstream image decoders, preprocessing, three-fold worker, browser caching and tests. The interface, safety checks, completed-month calculation, Italian text and optional ChatGPT handoff are adapted here. The resize uses an antialiased two-pass bilinear kernel. The app does not bundle GP plates or an API key. The review button only opens a prefilled draft. The user controls pasting the image and submitting it to the external service.

Use Node 24 and run `npm ci --ignore-scripts`, `npm test`, `npm run build` and `npm run preview`. Only serve the resulting dist directory from HTTPS or localhost. During the build, scripts/weights.mjs retrieves the three upstream ONNX files, verifying the pinned size and SHA-256 for each before packaging. The static release serves them from its own origin. To run interface tests with installed Chrome use `npm run test:e2e`. Set CHANNEL to msedge to test Edge. The optional inference and offline test uses a local research PNG supplied via CARPO_IMAGE. Use only a permitted, non-identifying image with a trusted build.

The upstream [MIT notice](public/upstream-license.txt), [model licence](public/model-license.txt), [model notice](public/model-notice.txt) and [runtime dependency notices](public/licenses.txt) are included. The [Ian Pan model](https://huggingface.co/ianpan/bone-age) is a pretrained research estimator. Outputs describe statistical estimates, not direct matching to an atlas. No diagnostic accuracy is asserted.
