import { it, expect } from "vitest";
import {
  todayRome,
  dateISO,
  completed,
  duration,
  gap,
  quickDetails,
  draft,
} from "../src/model";
it("validates calendar dates in Italian and ISO", () => {
  for (const x of ["14/03/2014", "14032014", "14.3.2014", "2014-03-14"])
    expect(dateISO(x)).toBe("2014-03-14");
  for (const x of ["03/14/2014", "10/9/10", "31/02/2020", "20 3", ""])
    expect(() => dateISO(x)).toThrow();
});
it("handles Rome time, month ends and birthday boundaries", () => {
  expect(todayRome(new Date("2025-03-30T22:30:00Z"))).toBe("2025-03-31");
  expect(completed("2020-02-29", "2021-02-28")).toBe(12);
  expect(completed("2020-01-31", "2020-02-28")).toBe(0);
  expect(completed("2010-03-12", "2020-06-11")).toBe(122);
  expect(() => completed("2020-02-29", "2018-02-27")).toThrow();
  expect(() => completed("2020-02-29", "2021-02-28", "2020-12-01")).toThrow();
});
it("recognises sex and DOB without inferring other text", () => {
  for (const s of ["f, 14/3/2014", "14032014 F", "F 2014-03-14"])
    expect(quickDetails(s)).toEqual({ birth: "14/03/2014", sex: "female" });
  expect(quickDetails("M 10/04/2015")?.sex).toBe("male");
  expect(quickDetails("Mario 01/01/2020")).toBeUndefined();
});
it("uses the same rounded number in the report", () => {
  expect(duration(145)).toBe("12 anni e 1 mese");
  expect(gap(-1)).toBe("−1 mese");
  expect(draft(125, 124)).toContain("superiore di circa 1 mese");
  expect(draft(125, 141)).toContain("inferiore di circa 16 mesi");
  expect(draft(125, 125)).toContain("coincidente");
  expect(draft(125, null)).not.toContain("cronologica");
  expect(draft(125, 125)).not.toContain("Greulich");
});

import { REVIEW_PROMPT, REVIEW_URL, sexLabel } from "../src/review";
it("keeps all case details out of the web link", () => {
  const dest = new URL(REVIEW_URL);
  expect(dest.origin).toBe("https://chatgpt.com");
  expect([...dest.searchParams.entries()]).toEqual([["prompt", REVIEW_PROMPT]]);
  expect(REVIEW_PROMPT).not.toMatch(
    /femminile|maschile|2016|2022|Carpo|http:|https:|base64/i,
  );
  expect(REVIEW_URL.length).toBeLessThan(2000);
  expect(REVIEW_PROMPT).toContain("Greulich");
  expect(REVIEW_PROMPT).toContain("astieniti");
});
it("draws the recorded sex explicitly and fails closed if missing", () => {
  expect(sexLabel("female")).toBe("FEMMINILE (F)");
  expect(sexLabel("male")).toBe("MASCHILE (M)");
  expect(() => sexLabel(undefined as never)).toThrow();
});
