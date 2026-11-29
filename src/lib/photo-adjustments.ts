import { z } from 'zod';

export const photoAdjustmentsSchema = z.strictObject({
  brightness: z.number().min(-100).max(100),
  gamma: z.number().min(0.25).max(3),
  contrast: z.number().min(-100).max(100),
  saturation: z.number().min(-100).max(100),
  warmth: z.number().min(-100).max(100),
  shadows: z.number().min(-100).max(100),
  highlights: z.number().min(-100).max(100),
  sharpness: z.number().min(0).max(100),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  straighten: z.number().min(-15).max(15),
  flip_horizontal: z.boolean(),
  flip_vertical: z.boolean(),
  crop: z.strictObject({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    width: z.number().min(1).max(100),
    height: z.number().min(1).max(100),
  }),
});
export type PhotoAdjustments = z.infer<typeof photoAdjustmentsSchema>;
export type PhotoEditVersion = {
  id: string;
  width: number;
  height: number;
  settings: PhotoAdjustments;
};
export const defaultAdjustments: PhotoAdjustments = {
  brightness: 0,
  gamma: 1,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  shadows: 0,
  highlights: 0,
  sharpness: 0,
  rotation: 0,
  straighten: 0,
  flip_horizontal: false,
  flip_vertical: false,
  crop: { x: 50, y: 50, width: 100, height: 100 },
};
export const photoRenderRequest = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  destination: z.enum(['website', 'instagram', 'both']),
  settings: photoAdjustmentsSchema.nullable(),
});
