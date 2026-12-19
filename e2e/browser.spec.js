import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

async function fakeImage(page) {
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 640;
    const c = canvas.getContext("2d");
    c.fillStyle = "#444";
    c.fillRect(0, 0, 480, 640);
    const png = await new Promise((r) => canvas.toBlob(r));
    const data = new DataTransfer();
    data.items.add(new File([png], "test.png", { type: "image/png" }));
    document.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  });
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
  const bad = [],
    errors = [];
  context.on("request", (req) => {
    const url = new URL(req.url());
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
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t) => (window.testText = t),
        write: async (arr) => {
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
      .waitFor({ timeout: 175000 });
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
  await page.locator("#review").click();
  await page.locator("#copyPrompt").click();
  expect(await page.evaluate(() => window.testText)).not.toMatch(
    /2016|2022|6 anni/,
  );
  await expect(page.locator("#copyImage")).toBeDisabled();
  await page.locator("#checked").check();
  await page.locator("#copyImage").click();
  await expect
    .poll(() => page.evaluate(() => window.testPng))
    .toBeGreaterThan(200);
  await page.keyboard.press("Escape");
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
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});
