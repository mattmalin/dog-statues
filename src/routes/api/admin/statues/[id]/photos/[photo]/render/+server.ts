import { error, json, type RequestHandler } from '@sveltejs/kit';
import { body, uuid } from '$lib/server/input';
import { photoRenderRequest } from '$lib/photo-adjustments';
import { savePhotoRender } from '$lib/server/photo-edits';
import { getDraft } from '$lib/server/statues';
export const GET: RequestHandler = async ({ params }) => {
  const photo = (await getDraft(uuid(params.id))).photos.find(
    (photo) => photo.id === uuid(params.photo),
  );
  if (!photo) error(404, 'Photo not found.');
  return json(photo);
};
export const POST: RequestHandler = async ({ params, request }) => {
  const statue = uuid(params.id),
    photo = uuid(params.photo);
  await savePhotoRender(statue, photo, await body(request, photoRenderRequest));
  return json({ photos: (await getDraft(statue)).photos });
};
