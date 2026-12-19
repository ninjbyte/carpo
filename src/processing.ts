import type { Crop, GrayImage } from "./types";
import { t } from "./i18n";

export function validateCrop(crop: Crop, width: number, height: number) {
  const { x0, y0, x1, y1 } = crop;
  return (
    [x0, y0, x1, y1].every(Number.isInteger) &&
    x0 >= 0 &&
    y0 >= 0 &&
    x1 <= width &&
    y1 <= height &&
    x1 - x0 >= 32 &&
    y1 - y0 >= 32
  );
}

// A wide screenshot can contain two black panels outside the radiograph.
// Only remove entire zero columns. Never infer a hand boundary or threshold near-black content.
export function trimSidebars(image: GrayImage): GrayImage {
  const { pixels, width, height, format } = image;
  if (!["PNG", "JPG", "JPEG", "WEBP"].includes(format) || width < height * 1.2)
    return image;
  let left = width,
    right = 0;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < left; x++) {
      if (pixels[row + x] !== 0) {
        left = x;
        break;
      }
    }
    for (let x = width - 1; x >= right; x--) {
      if (pixels[row + x] !== 0) {
        right = x + 1;
        break;
      }
    }
    if (left < width * 0.1 || width - right < width * 0.1) return image;
  }
  if (right - left < 128 || right - left > height) return image;
  return {
    ...image,
    ...cropPixels(image, { x0: left, x1: right, y0: 0, y1: height }),
  };
}

export function cropPixels(
  image: Pick<GrayImage, "pixels" | "width" | "height">,
  crop: Crop,
) {
  if (!validateCrop(crop, image.width, image.height))
    throw new Error(t("processing.cropTooSmall"));
  const width = crop.x1 - crop.x0,
    height = crop.y1 - crop.y0;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    pixels.set(
      image.pixels.subarray(
        (y + crop.y0) * image.width + crop.x0,
        (y + crop.y0) * image.width + crop.x1,
      ),
      y * width,
    );
  }
  return { pixels, width, height };
}

// np.unique + cumulative quantiles + np.interp, as in skimage.match_histograms.
export function matchHistogram(pixels: Uint8Array, referenceCounts: number[]) {
  if (
    referenceCounts.length !== 256 ||
    referenceCounts.some((n) => n < 0 || !Number.isFinite(n))
  ) {
    throw new Error(t("processing.badReference"));
  }
  const counts = new Float64Array(256);
  for (const value of pixels) counts[value]++;
  const refTotal = referenceCounts.reduce((a, b) => a + b, 0);
  if (!refTotal || !pixels.length)
    throw new Error(t("processing.emptyHistogram"));
  const quantiles: number[] = [],
    values: number[] = [];
  let cumulative = 0;
  referenceCounts.forEach((count, value) => {
    cumulative += count;
    if (count) {
      quantiles.push(cumulative / refTotal);
      values.push(value);
    }
  });
  const lookup = new Uint8Array(256);
  cumulative = 0;
  let j = 0;
  for (let value = 0; value < 256; value++) {
    if (!counts[value]) continue;
    cumulative += counts[value];
    const q = cumulative / pixels.length;
    while (j < quantiles.length - 1 && quantiles[j] < q) j++;
    let interpolated = values[j];
    if (j > 0 && q < quantiles[j]) {
      const t = (q - quantiles[j - 1]) / (quantiles[j] - quantiles[j - 1]);
      interpolated = values[j - 1] + t * (values[j] - values[j - 1]);
    }
    lookup[value] = Math.trunc(interpolated);
  }
  return Uint8Array.from(pixels, (value) => lookup[value]);
}

function roundEven(x: number) {
  const f = Math.floor(x);
  return x - f === 0.5 ? f + (f % 2) : Math.round(x);
}

// Two-pass, antialiased bilinear resampling to match the tested 8-bit Pillow pipeline.
function kernel(n: number, out: number) {
  const scale = n / out,
    span = Math.max(1, scale);
  return Array.from({ length: out }, (_, i) => {
    const center = (i + 0.5) * scale;
    const start = Math.max(0, Math.floor(center - span + 0.5));
    const end = Math.min(n, Math.floor(center + span + 0.5));
    const weights = Array.from({ length: end - start }, (_, j) =>
      Math.max(0, 1 - Math.abs(start + j + 0.5 - center) / span),
    );
    const sum = weights.reduce((v, w) => v + w, 0);
    return {
      start,
      weights: weights.map((w) => Math.round((w * 4194304) / sum)),
    };
  });
}
export function resizeAndPad(
  pixels: Uint8Array,
  width: number,
  height: number,
  size = 512,
) {
  const scale = size / Math.max(width, height);
  const w = Math.max(1, roundEven(width * scale)),
    h = Math.max(1, roundEven(height * scale));
  const mid = new Uint8Array(w * height),
    out = new Float32Array(size * size);
  const kx = kernel(width, w),
    ky = kernel(height, h);
  const left = Math.floor((size - w) / 2),
    top = Math.floor((size - h) / 2);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < w; x++) {
      const { start, weights } = kx[x];
      let sum = 2097152;
      for (let i = 0; i < weights.length; i++)
        sum += pixels[y * width + start + i] * weights[i];
      mid[y * w + x] = sum >>> 22;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const { start, weights } = ky[y];
      let sum = 2097152;
      for (let i = 0; i < weights.length; i++)
        sum += mid[(start + i) * w + x] * weights[i];
      out[(top + y) * size + left + x] = sum >>> 22;
    }
  return out;
}

export function rotateClockwise(image: GrayImage): GrayImage {
  const { width, height, pixels } = image;
  const rotated = new Uint8Array(pixels.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      rotated[x * height + height - y - 1] = pixels[y * width + x];
    }
  return { ...image, pixels: rotated, width: height, height: width };
}
