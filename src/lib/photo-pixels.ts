import type { PhotoAdjustments } from './photo-adjustments';

export function photoFrame(width: number, height: number, settings: PhotoAdjustments) {
  const quarter = settings.rotation % 180 !== 0;
  const w = quarter ? height : width,
    h = quarter ? width : height;
  const angle = (Math.abs(settings.straighten) * Math.PI) / 180;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  // Inscribe a rectangle in the straightened image so no empty corner wedges appear.
  const fit = Math.min(w / (c * w + s * h), h / (s * w + c * h));
  return { width: w * fit, height: h * fit };
}

export function editPixels(
  source: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  settings: PhotoAdjustments,
  maxEdge = 1800,
) {
  const frame = photoFrame(width, height, settings),
    crop = settings.crop;
  const cropWidth = (frame.width * crop.width) / 100,
    cropHeight = (frame.height * crop.height) / 100;
  const scale = Math.min(1, maxEdge / Math.max(cropWidth, cropHeight));
  const w = Math.max(1, Math.round(cropWidth * scale)),
    h = Math.max(1, Math.round(cropHeight * scale));
  const output = new Uint8ClampedArray(w * h * 4);
  const left = ((frame.width - cropWidth) * crop.x) / 100 - frame.width / 2;
  const top = ((frame.height - cropHeight) * crop.y) / 100 - frame.height / 2;
  const angle = ((settings.rotation + settings.straighten) * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const lookup = new Float64Array(256),
    brightness = 2 ** (settings.brightness / 100);
  for (let i = 0; i < 256; i++)
    lookup[i] = Math.min(1, Math.max(0, (i / 255) * brightness)) ** (1 / settings.gamma);
  const contrast = 1 + settings.contrast / 100,
    saturation = 1 + settings.saturation / 100;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = (left + ((x + 0.5) * cropWidth) / w) * (settings.flip_horizontal ? -1 : 1);
      const py = (top + ((y + 0.5) * cropHeight) / h) * (settings.flip_vertical ? -1 : 1);
      const sx = Math.min(width - 1, Math.max(0, c * px + s * py + width / 2 - 0.5));
      const sy = Math.min(height - 1, Math.max(0, -s * px + c * py + height / 2 - 0.5));
      const x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        dx = sx - x0,
        dy = sy - y0;
      const a = (y0 * width + x0) * 4,
        b = (y0 * width + Math.min(width - 1, x0 + 1)) * 4;
      const d = (Math.min(height - 1, y0 + 1) * width + x0) * 4,
        e = (Math.min(height - 1, y0 + 1) * width + Math.min(width - 1, x0 + 1)) * 4;
      const channel = (i: number) =>
        lookup[
          Math.round(
            (source[a + i] * (1 - dx) + source[b + i] * dx) * (1 - dy) +
              (source[d + i] * (1 - dx) + source[e + i] * dx) * dy,
          )
        ];
      let r = channel(0),
        g = channel(1),
        blue = channel(2);
      const lum = clamp(0.2126 * r + 0.7152 * g + 0.0722 * blue);
      const tone =
        (settings.shadows / 100) * 0.35 * (1 - lum) ** 2 +
        (settings.highlights / 100) * 0.35 * lum ** 2;
      r = (r + tone - 0.5) * contrast + 0.5;
      g = (g + tone - 0.5) * contrast + 0.5;
      blue = (blue + tone - 0.5) * contrast + 0.5;
      const grey = 0.2126 * r + 0.7152 * g + 0.0722 * blue;
      r = (grey + (r - grey) * saturation) * (1 + settings.warmth / 500);
      g = grey + (g - grey) * saturation;
      blue = (grey + (blue - grey) * saturation) * (1 - settings.warmth / 500);
      const index = (y * w + x) * 4;
      output[index] = clamp(r) * 255;
      output[index + 1] = clamp(g) * 255;
      output[index + 2] = clamp(blue) * 255;
      output[index + 3] = 255;
    }
  if (settings.sharpness) {
    const before = output.slice(),
      strength = (settings.sharpness / 100) * 1.5;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let channel = 0; channel < 3; channel++) {
          let sum = 0;
          for (let yy = -1; yy <= 1; yy++)
            for (let xx = -1; xx <= 1; xx++)
              sum +=
                before[
                  (Math.max(0, Math.min(h - 1, y + yy)) * w +
                    Math.max(0, Math.min(w - 1, x + xx))) *
                    4 +
                    channel
                ];
          const index = (y * w + x) * 4 + channel;
          output[index] = before[index] + strength * (before[index] - sum / 9);
        }
  }
  return { data: output, width: w, height: h };
}
