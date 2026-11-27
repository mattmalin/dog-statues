import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { idSchema } from '$lib/model';
import { body, uuid } from '$lib/server/input';
import { getPotentialReference, setPotentialReference } from '$lib/server/potential-links';
import { getDraft } from '$lib/server/statues';
const schema = z.strictObject({
  potential_id: idSchema.nullable(),
  expected_potential_id: idSchema.nullable(),
});
export const GET: RequestHandler = async ({ params }) => {
  const id = uuid(params.id);
  await getDraft(id);
  return json(await getPotentialReference(id));
};
export const PATCH: RequestHandler = async ({ params, request }) => {
  const data = await body(request, schema);
  return json(
    await setPotentialReference(
      uuid(params.id),
      data.potential_id?.toLowerCase() ?? null,
      data.expected_potential_id?.toLowerCase() ?? null,
    ),
  );
};
