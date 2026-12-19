import { test, expect } from "@playwright/test";
import { join } from "node:path";

const atlas = process.env.CARPO_ATLAS;
const img = process.env.CARPO_IMAGE;
const shots = process.env.SNAPS;
async function capture(page, name) {
  if (shots)
    await page.screenshot({ path: join(shots, "carpo-" + name + ".png") });
}
async function install(page, remember = true, file = atlas) {
  await page.locator("#atlasButton").click();
  await page.locator("#gpRemember").setChecked(remember);
  await page.locator("#gpFile").setInputFiles(file);
  await expect(page.locator("#gpState")).toContainText("41 tavole attive");
  await expect(page.locator("#gpStorage")).toContainText(
    remember ? "Salvato" : "solo in questa",
  );
  await page.locator("#gpDone").click();
}
// Independent UI test. The complete worker is exercised in browser.spec.js.
async function simulate(page) {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage({ sex }) {
        const months = sex === "female" ? 72 : 104;
        this.onmessage({
          data: {
            type: "result",
            months,
            folds: [months, months, months],
            seconds: 1,
          },
        });
      }
      terminate() {}
    };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t) => {
          window.copied = t;
        },
      },
    });
  });
}
async function analyze(page, sex = "female", birth = true) {
  await page.locator("#file").setInputFiles(img);
  await expect(page.locator("#preview")).toBeVisible();
  await page.locator('input[value="' + sex + '"]').check({ force: true });
  if (birth) await page.locator("#dob").fill("14/03/2016");
  await page.locator("#exam").fill("2022-05-01");
  await page.locator("#analyze").click();
  await expect(page.locator("#result")).toBeVisible();
}
async function confirm(page) {
  await page.locator("#gpSeen").check();
  await page.locator("#gpConfirm").click();
  await expect(page.locator("#draft")).toContainText("Greulich e Pyle");
}

test("unrelated file is rejected", async ({ page }) => {
  await page.goto("./");
  await page.locator("#atlasButton").click();
  await expect(page.locator("#gpChoose")).toBeEnabled();
  await page
    .locator("#gpFile")
    .setInputFiles({
      name: "bad.carpo",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("abc"),
    });
  await expect(page.locator("#gpError")).toBeVisible();
  await expect(page.locator("#gpDot")).toBeHidden();
});

test("one import, three references, review and privacy across cases", async ({
  page,
  context,
}) => {
  test.skip(!atlas || !img, "Set authorised local test files");
  const errors = [],
    outside = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await simulate(page);
  await page.goto("./", { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Exercise local storage, rendering and copy with the entire browser offline.
  await context.setOffline(true);
  const origin = new URL(page.url()).origin;
  context.on("request", (r) => {
    const url = new URL(r.url());
    if (
      r.method() !== "GET" ||
      url.origin !== origin ||
      !["https:", "http:", "blob:"].includes(url.protocol) ||
      url.search
    )
      outside.push(r.method() + " " + url.protocol + url.pathname.slice(0, 55));
  });
  await install(page);
  await page.reload();
  await expect(page.locator("#gpDot")).toBeVisible();
  await analyze(page);
  const ref = page.locator("#gpRefs .ageChoice");
  await expect(ref).toHaveText([
    "5 anni",
    "5 anni e 9 mesi",
    "6 anni e 10 mesi",
  ]);
  await expect(page.locator("#gpExpand")).toBeVisible();
  await expect(page.locator("#gpRefs img")).toHaveCount(3);
  await expect(page.locator("#gpConfirm")).toBeDisabled();
  await expect(page.locator("#draft")).not.toContainText("Greulich");
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, "triplet");
  await page.locator(".plate").nth(1).click();
  await expect(page.locator("#gpZoom")).toBeVisible();
  await page.locator("#gpPlus").click();
  await expect(page.locator("#gpFit")).toHaveText("150%");
  await page.locator("#gpFit").click();
  await page.locator("#gpChoices button").last().click();
  await expect(page.locator("#bigCaption")).toContainText("F15");
  await page.locator("#gpChoices button").nth(1).click();
  await page.locator("#bigPlate").evaluate((i) => i.decode());
  await capture(page, "zoom");
  await page.locator("#gpSelect").click();
  await expect(page.locator("#bigCase")).toHaveAttribute("width", "1");
  await expect(page.locator("#gpYears")).toHaveValue("5");
  await expect(page.locator("#gpMonths")).toHaveValue("9");
  await expect(page.locator("#draft")).toBeEmpty();
  await confirm(page);
  await expect(page.locator("#bone")).toHaveText("6 anni");
  await expect(page.locator("#delta")).toHaveText("−4 mesi");
  await expect(page.locator("#draft")).toContainText(
    "5 anni e 9 mesi, inferiore di 4 mesi",
  );
  await page.locator("#copy").click();
  expect(await page.evaluate(() => window.copied)).toBe(
    await page.locator("#draft").innerText(),
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, "confirmed");
  await page.locator("#gpAmend").click();
  await expect(page.locator("#gpSeen")).not.toBeChecked();
  await page.locator("#gpYears").selectOption("6");
  await page.locator("#gpMonths").selectOption("2");
  await confirm(page);
  await expect(page.locator("#draft")).toContainText(
    "6 anni e 2 mesi, superiore di 1 mese",
  );
  await page.locator("#gpPrev").click();
  await expect(page.locator("#gpSeen")).not.toBeChecked();
  await expect(page.locator("#draft")).toBeEmpty();
  await expect(ref.first()).toHaveAttribute("data-plate", "F12");
  await page.locator("#gpNext").click();
  await page.locator("#gpRestore").click();
  await expect(page.locator("#gpYears")).toHaveValue("6");
  await page.locator("#gpYears").selectOption("13");
  await expect(ref.nth(1)).toHaveAttribute("data-plate", "F21");
  await page.locator("#gpWithhold").check();
  await confirm(page);
  await expect(page.locator("#delta")).toHaveText("—");
  await expect(page.locator("#draft")).toContainText("non è possibile");
  await page.locator("#reset").click();
  await expect(page.locator("#gpRefs img")).toHaveCount(0);
  await expect(page.locator("#draft")).toBeEmpty();
  await expect(page.locator("#dob")).toHaveValue("");
  await analyze(page, "male", false);
  await expect(ref.nth(1)).toHaveAttribute("data-plate", "M18");
  await expect(page.locator("#gpExpand")).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 390) await capture(page, "mobile");
  }
  await ref.nth(1).click();
  await confirm(page);
  await expect(page.locator("#draft")).not.toContainText("cronologica");
  await expect(page.locator("#draft")).toContainText("maschile");
  await page.locator("#atlasButton").click();
  await page.locator("#gpRemove").click();
  await expect(page.locator("#gpDot")).toBeHidden();
  await page.locator("#gpDone").click();
  await expect(page.locator("#gpRefs img")).toHaveCount(0);
  await expect(page.locator("#gpAffirm")).toContainText("nel mio atlante");
  await expect(page.locator("#draft")).toBeEmpty();
  await page.reload();
  await expect(page.locator("#gpDot")).toBeHidden();
  await install(page, false);
  await page.reload();
  await page.locator("#atlasButton").click();
  await expect(page.locator("#gpChoose")).toBeEnabled();
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test("Gaskin is identified throughout and never attributed to GP", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.CARPO_GASKIN || !img,
    "Set authorised local test files",
  );
  await simulate(page);
  await page.goto("./", { waitUntil: "networkidle" });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await install(page, true, process.env.CARPO_GASKIN);
  await page.reload();
  await analyze(page);
  await expect(page.locator("#viewTitle")).toContainText("Gaskin");
  await expect(page.locator("#gpRefs .gpLabel").nth(1)).toHaveText(
    "F · p. 105",
  );
  await page.locator("#gpExpand").click();
  await page.locator("#bigPlate").evaluate((i) => i.decode());
  await capture(page, "gaskin");
  await page.locator("#gpSelect").click();
  await expect(page.locator("#gpAffirm")).toContainText("Gaskin");
  await page.locator("#gpSeen").check();
  await page.locator("#gpConfirm").click();
  await expect(page.locator("#draft")).toContainText("Gaskin et al.");
  await expect(page.locator("#draft")).not.toContainText("Greulich");
  await expect(page.locator("#draft")).toContainText("5 anni e 9 mesi");
});
