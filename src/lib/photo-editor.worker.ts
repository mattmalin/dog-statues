import { editPixels } from './photo-pixels';
import type { PhotoAdjustments } from './photo-adjustments';
let source: { data: Uint8ClampedArray; width: number; height: number };
self.onmessage = (event: MessageEvent<{ source?: typeof source; settings?: PhotoAdjustments }>) => {
  if (event.data.source) source = event.data.source;
  if (event.data.settings && source) {
    try {
      const result = editPixels(source.data, source.width, source.height, event.data.settings, 800);
      self.postMessage(result, { transfer: [result.data.buffer] });
    } catch {
      self.postMessage({ error: 'Preview could not be rendered.' });
    }
  }
};
