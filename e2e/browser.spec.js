import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

async function fakeImage(page, wide = false) {
  await page.evaluate(async (wide) => {
    const canvas = document.createElement("canvas");
    canvas.width = wide ? 1120 : 480;
    canvas.height = 640;
    const c = canvas.getContext("2d");
    c.fillStyle = "#000";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = "#444";
    c.fillRect(wide ? 320 : 0, 0, 480, 640);
    const png = await new Promise((r) => canvas.toBlob(r));
    const data = new DataTransfer();
    data.items.add(new File([png], "test.png", { type: "image/png" }));
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, wide);
  await expect(page.locator("#preview")).toBeVisible();
}
async function pasteText(page, txt) {
  await page.evaluate((txt) => {
    const data = new DataTransfer();
    data.setData("text/plain", txt);
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, txt);
}
test("validation, dates, crop, rotate, clear and replacement", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#analyze").click();
  await expect(page.locator("#alert")).toContainText("radiografia");
  await fakeImage(page);
  await page.locator("#analyze").click();
  await expect(page.locator("#alert")).toContainText("sesso");
  await pasteText(page, "F, 14/03/2014");
  await expect(page.locator("#dob")).toHaveValue("14/03/2014");
  await page.locator("#exam").fill("2023-03-13");
  await expect(page.locator("#chrono")).toHaveText("8 anni e 11 mesi");
  await page.locator("#dob").fill("31/02/2014");
  await page.locator("#analyze").click();
  await expect(page.locator("#alert")).toContainText("data");
  await page.locator("#dob").fill("14032014");
  await page.locator("#analyze").click();
  await expect(page.locator("#alert")).toContainText("contrasto");
  await page.locator("#rotate").click();
  await expect(page.locator("#format")).toHaveText("640 × 480 px");
  await page.locator("#invert").click();
  await page.locator("#crop").click();
  const b = await page.locator("#canvas").boundingBox();
  await page.mouse.move(b.x + 5, b.y + 5);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.8);
  await page.mouse.up();
  await expect(page.locator("#format")).not.toHaveText("640 × 480 px");
  await page.locator("#restore").click();
  await expect(page.locator("#format")).toHaveText("480 × 640 px");
  await fakeImage(page);
  await expect(page.locator("#dob")).toHaveValue("");
  await expect(page.locator("input[name=sex]:checked")).toHaveCount(0);
  await page.locator("#reset").click();
  await expect(page.locator("#drop")).toBeVisible();
});
test("large black sidebars are removed and fully reversible", async ({
  page,
}) => {
  await page.goto("./");
  await fakeImage(page, true);
  await expect(page.locator("#format")).toHaveText("480 × 640 px");
  await expect(page.locator("#tip")).toContainText("Bande laterali");
  await page.locator("#restore").click();
  await expect(page.locator("#format")).toHaveText("1120 × 640 px");
  await expect(page.locator("#tip")).not.toContainText("Bande laterali");
});
test("small screens and help", async ({ page }) => {
  await page.goto("./");
  for (const width of [320, 375, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.locator("#help").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#privacy").click();
  await expect(page.locator("#privacyPanel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#credits").click();
  await expect(page.locator("#creditsPanel")).toBeVisible();
});
test("real local inference, copy, optional review, offline reopen and reset", async ({
  page,
  context,
  baseURL,
}) => {
  test.skip(
    !process.env.CARPO_IMAGE,
    "Set CARPO_IMAGE to a deidentified research PNG",
  );
  test.setTimeout(750000);
  const targets = [];
  // Exercise a real popup and exact navigation without handing an external AI any data.
  await context.route("https://chatgpt.com/**", async (route) => {
    targets.push(route.request().url());
    await route.fulfill({
      contentType: "text/html",
      body: "<title>Isolated navigation test</title>",
    });
  });
  const bad = [],
    errors = [];
  context.on("request", (req) => {
    const url = new URL(req.url());
    if (
      req.method() === "GET" &&
      url.protocol === "blob:" &&
      url.origin === new URL(baseURL).origin
    )
      return;
    if (url.origin === "https://chatgpt.com" && req.method() === "GET") return;
    if (
      req.method() !== "GET" ||
      !req.url().startsWith(baseURL) ||
      !/^$|^\?sha256=[a-f0-9]{64}$/.test(url.search)
    )
      bad.push(req.method() + " " + url.pathname);
  });
  page.on("pageerror", (err) => errors.push(err.message));
  // Isolated clipboard for the test. Do not overwrite the workstation clipboard.
  await page.addInitScript(() => {
    const open = window.open.bind(window);
    window.open = (...args) => (window.blockOpen ? null : open(...args));
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t) => (window.testText = t),
        write: async (arr) => {
          if (window.rejectCopy)
            throw new DOMException(
              "Test permission refusal",
              "NotAllowedError",
            );
          window.testBlob = await arr[0].getType("image/png");
          window.testPng = await arr[0]
            .getType("image/png")
            .then((b) => b.size);
        },
      },
    });
  });
  await page.goto("./", { waitUntil: "networkidle" });
  const url = readFileSync(process.env.CARPO_IMAGE).toString("base64");
  async function run() {
    await page.evaluate(async (url) => {
      const image = Uint8Array.from(atob(url), (v) => v.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([image], "test.png", { type: "image/png" }));
      document.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    }, url);
    await expect(page.locator("#preview")).toBeVisible();
    await pasteText(page, "F, 14/03/2016");
    await page.locator("#exam").fill("2022-05-01");
    await page.locator("#analyze").click();
    await page
      .locator("#alert:visible,#result:visible")
      .first()
      .waitFor({ timeout: 620000 });
    expect(await page.locator("#alert").textContent()).toBe("");
    return page.locator("#bone").innerText();
  }
  const age = await run();
  if (process.env.CARPO_EXPECT) expect(age).toBe(process.env.CARPO_EXPECT);
  await expect(page.locator("#actual")).toHaveText("6 anni e 1 mese");
  await page.locator("#copy").click();
  expect(await page.evaluate(() => window.testText)).toBe(
    await page.locator("#draft").innerText(),
  );
  await expect(page.locator("#reviewLimit")).toBeVisible();
  await expect(page.locator("#reviewLimit")).toContainText("sottostimare");
  await expect(page.locator("#review")).toBeDisabled();
  await expect(page.locator("#copyImage")).toBeDisabled();
  await page.locator("#checked").check();
  const expected = await page.locator("#prompt").textContent();
  expect(expected).toMatch(/Greulich/);
  const target = "https://chatgpt.com/?prompt=" + encodeURIComponent(expected);
  expect(new URL(target).searchParams.get("prompt")).toBe(expected);
  expect(target).not.toMatch(
    /2016|2022|6%20anni|femminile|maschile|data:image/i,
  );
  await page.evaluate(() => (window.rejectCopy = true));
  await page.locator("#review").click();
  await expect(page.locator("#copyNote")).toContainText("Copia non riuscita");
  expect(context.pages().length).toBe(1);
  await page.evaluate(() => {
    window.rejectCopy = false;
    window.blockOpen = true;
  });
  await page.locator("#review").click();
  await expect(page.locator("#openReview")).toBeVisible();
  expect(await page.locator("#openReview").getAttribute("href")).toBe(target);
  await page.evaluate(() => (window.blockOpen = false));
  const popupPromise = context.waitForEvent("page");
  await page.locator("#review").click();
  const popup = await popupPromise;
  await popup.waitForURL(target);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
  expect(targets).toEqual([target]);
  const check = await page.evaluate(async () => {
    const bitmap = await createImageBitmap(window.testBlob);
    const orig = document.getElementById("canvas");
    const out = document.createElement("canvas");
    out.width = bitmap.width;
    out.height = bitmap.height;
    const c = out.getContext("2d");
    c.drawImage(bitmap, 0, 0);
    const margin = out.height - orig.height;
    const x = Math.floor((out.width - orig.width) / 2);
    const painted = c.getImageData(x, margin, orig.width, orig.height).data;
    const source = orig
      .getContext("2d")
      .getImageData(0, 0, orig.width, orig.height).data;
    const title = c.getImageData(0, 0, out.width, margin).data;
    return {
      match: source.every((v, i) => painted[i] === v),
      margin,
      white: title.some((v, i) => i % 4 === 0 && v === 255),
    };
  });
  expect(check.match).toBe(true);
  expect(check.margin).toBeGreaterThan(0);
  expect(check.white).toBe(true);
  const band = await page.evaluate(async () => {
    const bytes = new Uint8Array(await window.testBlob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768)
      s += String.fromCharCode(...bytes.slice(i, i + 32768));
    return btoa(s);
  });
  if (process.env.CARPO_EXPORT)
    await import("node:fs").then((fs) =>
      fs.writeFileSync(process.env.CARPO_EXPORT, Buffer.from(band, "base64")),
    );
  await page.locator("#copyPrompt").click();
  expect(await page.evaluate(() => window.testText)).toBe(expected);
  await page.locator("#copyImage").click();
  await expect(page.locator("#copyNote")).toContainText("Immagine copiata");
  expect(targets).toHaveLength(1);
  await page.locator("#checked").uncheck();
  await expect(page.locator("#review")).toBeDisabled();
  await page.locator("#checked").check();
  await page.locator("#edit").click();
  await expect(page.locator("#review")).toBeDisabled();
  await expect(page.locator("#checked")).not.toBeChecked();
  await page.locator("#reset").click();
  await expect(page.locator("#draft")).toHaveText("");
  await expect(page.locator("#dob")).toHaveValue("");
  await expect(page.locator("#canvas")).toHaveAttribute("width", "1");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const cacheUrls = await page.evaluate(async () => {
    let paths = [];
    for (const name of await caches.keys())
      paths.push(...(await (await caches.open(name)).keys()).map((q) => q.url));
    return paths;
  });
  expect(cacheUrls.filter((r) => r.includes(".onnx?"))).toHaveLength(3);
  expect(cacheUrls.join("")).not.toMatch(/test\.png|2016-03-14|2022-05-01/);
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await run()).toBe(age);
  if (process.env.CARPO_ATLAS) {
    await page.locator("#gpConnect").click();
    await page.locator("#gpFile").setInputFiles(process.env.CARPO_ATLAS);
    await expect(page.locator("#gpState")).toContainText("41 tavole attive");
    await page.locator("#gpDone").click();
    await expect(page.locator("#gpExpand")).toBeVisible();
    await page.locator("#gpRefs .ageChoice").nth(1).click();
    await page.locator("#gpSeen").check();
    await page.locator("#gpConfirm").click();
    await expect(page.locator("#draft")).toContainText("Greulich e Pyle");
    if (age === "6 anni")
      await expect(page.locator("#draft")).toContainText(
        "5 anni e 9 mesi, inferiore di 4 mesi",
      );
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});
