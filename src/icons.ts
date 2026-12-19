const paths: Record<string, string> = {
  book: "M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21",
  zoom: "M17 17L22 22M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10M6 10H14M10 6V14",
  scan: "M8 3H4Q3 3 3 4V8 M16 3H20Q21 3 21 4V8 M3 16V20Q3 21 4 21H8 M16 21H20Q21 21 21 20V16 M5 12H19",
  arrow: "M4 12H20 M14 6 20 12 14 18",
  folder: "M3 19V5Q3 4 4 4H9L12 7H19Q20 7 20 8V10 M3 19 6 10H22L19 19Z",
  female: "M12 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 1 0 0 11M12 14V22M8 18H16",
  male: "M9.5 21a6.5 6.5 0 1 0 0-13 6.5 6.5 0 1 0 0 13M14 10 21 3M14 3H21V10",
  crop: "M6 2V18H22 M2 6H18V22",
  invert: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18V21 M15 6V18M18 9V15",
  rotate: "M21 10A9 9 0 1 0 20 16 M21 4V10H15",
  undo: "M4 5V11H10 M4 11Q9 5 15 7C22 9 22 17 16 19H9",
  plus: "M12 5V19M5 12H19",
  close: "M6 6 18 18 M6 18 18 6",
  shield: "M12 2 20 5V11Q20 18 12 22Q4 18 4 11V5Z M8.7 11.6l2.2 2.2 4.6-4.6",
  help: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M9 9Q9 6.5 12 6.5C16 6.5 16 10 13.5 11.4Q12 12 12 14M12 17v.2",
  info: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20 M12 11V16M12 7.6v.2",
  clipboard: "M8 5H5V21H19V5H16M8 3H16V7H8Z M9 12H15M9 16H13",
  copy: "M8 8H20V21H8Z M15 5V3H4V16H5",
  compare: "M4 8H20L16 4 M20 16H4L8 20",
};
export function icons() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-i]")) {
    el.innerHTML =
      '<svg fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      paths[el.dataset.i!] +
      '"/></svg>';
  }
}
