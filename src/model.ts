export type Sex = "female" | "male";
export function todayRome(date = new Date()) {
  const values = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Rome",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((k) => values.find((v) => v.type === k)!.value)
    .join("-");
}
export const displayDate = (iso: string) => iso.split("-").reverse().join("/");
export function dateISO(text: string) {
  const s = text.trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const local =
    s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/) ||
    s.match(/^(\d{2})(\d{2})(\d{4})$/);
  const value = iso
    ? s
    : local
      ? [local[3], local[2].padStart(2, "0"), local[1].padStart(2, "0")].join(
          "-",
        )
      : "";
  const dt = new Date(value + "T00:00:00Z");
  if (
    !value ||
    !Number.isFinite(dt.getTime()) ||
    dt.toISOString().slice(0, 10) !== value ||
    dt.getUTCFullYear() < 1900
  )
    throw Error("Controlla la data. Usa il formato GG/MM/AAAA.");
  return value;
}
export function completed(birth: string, exam: string, now = todayRome()) {
  const b = dateISO(birth),
    e = dateISO(exam);
  if (e > now) throw Error("La data dell’esame è futura.");
  if (b > e) throw Error("La nascita è successiva all’esame.");
  const [y, m, d] = b.split("-").map(Number),
    [Y, M, D] = e.split("-").map(Number);
  const end = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  return 12 * (Y - y) + M - m - Number(D < Math.min(end, d));
}
export function duration(n: number) {
  const y = Math.floor(n / 12),
    m = n % 12;
  return [
    y === 1 ? "1 anno" : y ? y + " anni" : "",
    m === 1 ? "1 mese" : m || !y ? m + " mesi" : "",
  ]
    .filter(Boolean)
    .join(" e ");
}
export function gap(n: number) {
  return n === 0
    ? "0 mesi"
    : (n > 0 ? "+" : "−") +
        Math.abs(n) +
        (Math.abs(n) === 1 ? " mese" : " mesi");
}
export function draft(n: number, age: number | null) {
  let s =
    "Sulla radiografia della mano e del polso sinistri, la stima automatizzata dell’età ossea è di circa " +
    duration(n);
  if (age !== null) {
    const d = n - age;
    s +=
      d === 0
        ? ", coincidente con l’età cronologica"
        : ", " +
          (d > 0 ? "superiore" : "inferiore") +
          " di circa " +
          Math.abs(d) +
          (Math.abs(d) === 1 ? " mese" : " mesi") +
          " all’età cronologica di " +
          duration(age);
  }
  return s + ".";
}
export function quickDetails(s: string) {
  const raw = s.trim().toUpperCase();
  const date = "(\\d{1,2}[./-]\\d{1,2}[./-]\\d{4}|\\d{8}|\\d{4}-\\d{2}-\\d{2})";
  const a = raw.match(new RegExp("^([FM])[ ,;\\t]+" + date + "$"));
  const b = raw.match(new RegExp("^" + date + "[ ,;\\t]+([FM])$"));
  if (!a && !b) return;
  return {
    sex: ((a ? a[1] : b![2]) === "F" ? "female" : "male") as Sex,
    birth: displayDate(dateISO(a ? a[2] : b![1])),
  };
}
