import { it, expect } from "vitest";
import {
  index,
  windowStart,
  inRange,
  gpDraft,
  decodeAtlas,
  plateLabel,
} from "../src/atlas";
it("centres on the nearest reference, preferring the earlier on a tie", () => {
  expect(index.male).toHaveLength(22);
  expect(index.female).toHaveLength(19);
  expect(index.male[windowStart("male", 104) + 1]).toEqual({
    id: "M18",
    age: 108,
    page: 97,
  });
  expect(index.female[windowStart("female", 72) + 1].age).toBe(69);
  expect(index.male[windowStart("male", 114) + 1].age).toBe(108);
  expect(index.male[windowStart("male", 114.6) + 1].age).toBe(120);
});
it("always shows exactly three ordered references of the right sex at either end", () => {
  for (const s of ["male", "female"] as const) {
    const all = index[s];
    for (let month = 0; month <= 239; month++) {
      const start = windowStart(s, month),
        plates = all.slice(start, start + 3);
      expect(plates).toHaveLength(3);
      expect(
        plates.every(
          (p, i) =>
            p.id[0] === s.charAt(0).toUpperCase() &&
            (!i || p.age > plates[i - 1].age),
        ),
      ).toBe(true);
      if (inRange(s, month))
        expect(plates[0].age <= month && month <= plates[2].age).toBe(true);
    }
  }
});
it("uses the reviewed months and sex and omits unavailable chronological age", () => {
  expect(gpDraft("female", 69, 73)).toContain(
    "5 anni e 9 mesi, inferiore di 4 mesi all’età cronologica di 6 anni e 1 mese.",
  );
  expect(gpDraft("male", 121, 120)).toContain("superiore di 1 mese");
  expect(gpDraft("male", 121, 120)).toContain("sesso maschile");
  expect(gpDraft("female", 120, 120)).toContain(
    "corrispondente all’età cronologica",
  );
  expect(gpDraft("female", 120, null)).not.toContain("cronologica");
});
it("prints the correct source and pagination for both editions", () => {
  expect(index.male[18].page).toBe(115);
  expect(index.female[5].page).toBe(153);
  expect(index.female.at(-1)?.page).toBe(179);
  expect(plateLabel(index.male[9], "gaskin")).toBe("M · p. 49");
  expect(plateLabel(index.female[5], "gaskin")).toBe("F · p. 105");
  expect(gpDraft("male", 108, null, "gaskin")).not.toMatch(/Greulich/);
});
it("rejects extrapolation and allows withholding", () => {
  for (const v of [0, 31, NaN, 219, 100.1])
    expect(() => gpDraft("male", v, null)).toThrow();
  expect(gpDraft("female", null, null)).not.toMatch(/[0-9]/);
  expect(gpDraft("female", null, 194)).not.toMatch(
    /superiore|inferiore|corrisponde/,
  );
});
it("rejects invalid archives even when the file size matches", async () => {
  await expect(decodeAtlas(new Blob(["abc"]))).rejects.toThrow(
    "non riconosciuto",
  );
  await expect(
    decodeAtlas(new Blob([new Uint8Array(19412665)])),
  ).rejects.toThrow("non riconosciuto");
});
