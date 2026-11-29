import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { error } from '@sveltejs/kit';
import type { z } from 'zod';
import { photoRenderRequest, type PhotoEditVersion } from '$lib/photo-adjustments';
import { editPixels } from '$lib/photo-pixels';
import { database, writeLock } from './db';
import { put, readPhoto } from './storage';
import type { Photo } from '$lib/model';
type Store = Parameters<Parameters<ReturnType<typeof database>['write']>[0]>[0];
type StoredEdit = Omit<PhotoEditVersion, 'settings'> & { photo_id: string; settings: string };

export async function decoratePhotoEdits(photos: Photo[], db: Store) {
  if (!photos.length) return photos;
  const rows = await db.all<StoredEdit>(
    'SELECT e.id,e.photo_id,e.settings,e.width,e.height FROM photo_edits e JOIN media_assets p ON p.id=e.photo_id WHERE p.statue_id=@statue AND (e.id=p.web_edit_id OR e.id=p.instagram_edit_id)',
    { statue: photos[0].statue_id },
  );
  const versions = new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        width: row.width,
        height: row.height,
        settings: JSON.parse(row.settings),
      } as PhotoEditVersion,
    ]),
  );
  return photos.map((photo) => ({
    ...photo,
    web_edit: photo.web_edit_id ? (versions.get(photo.web_edit_id) ?? null) : null,
    instagram_edit: photo.instagram_edit_id
      ? (versions.get(photo.instagram_edit_id) ?? null)
      : null,
  }));
}

let processing = 0;
export async function savePhotoRender(
  statue: string,
  photo: string,
  request: z.infer<typeof photoRenderRequest>,
) {
  const [prior] = await database().all<{ edit_revision: number }>(
    'SELECT edit_revision FROM media_assets WHERE id=@photo AND statue_id=@statue',
    { photo, statue },
  );
  if (!prior) error(404, 'Photo not found.');
  if (prior.edit_revision !== request.revision)
    error(
      409,
      'This photo was edited in another tab. Reopen Edit photo to load the latest version.',
    );
  if (processing >= 2) error(429, 'The photo editor is busy. Try saving again shortly.');
  processing++;
  try {
    let version: PhotoEditVersion | null = null;
    if (request.settings) {
      const baseline = await sharp(await readPhoto(statue, photo, 'web'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const result = editPixels(
        baseline.data,
        baseline.info.width,
        baseline.info.height,
        request.settings,
      );
      const jpeg = await sharp(result.data, {
        raw: { width: result.width, height: result.height, channels: 4 },
      })
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
      const thumb = await sharp(jpeg)
        .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 77 })
        .toBuffer();
      version = {
        id: randomUUID(),
        width: result.width,
        height: result.height,
        settings: request.settings,
      };
      await put(`${statue}/${photo}/edits/${version.id}/web`, jpeg);
      await put(`${statue}/${photo}/edits/${version.id}/thumb`, thumb);
    }
    await database().write(async (db) => {
      if (
        !(await db.all(`SELECT id FROM statues ${writeLock} WHERE id=@statue`, { statue })).length
      )
        error(404, 'Statue not found.');
      const [row] = await db.all<{ edit_revision: number }>(
        `SELECT edit_revision FROM media_assets ${writeLock} WHERE id=@photo AND statue_id=@statue`,
        { photo, statue },
      );
      if (!row) error(404, 'Photo not found.');
      if (row.edit_revision !== request.revision)
        error(
          409,
          'This photo was edited in another tab. Reopen Edit photo to load the latest version.',
        );
      const now = new Date().toISOString();
      if (version)
        await db.run(
          'INSERT INTO photo_edits (id,photo_id,settings,width,height,created_at) VALUES (@id,@photo,@settings,@width,@height,@now)',
          {
            id: version.id,
            photo,
            settings: JSON.stringify(version.settings),
            width: version.width,
            height: version.height,
            now,
          },
        );
      const destination = request.destination;
      const columns = [
        destination !== 'instagram' ? 'web_edit_id=@edit' : '',
        destination !== 'website' ? 'instagram_edit_id=@edit' : '',
      ]
        .filter(Boolean)
        .join(',');
      await db.run(
        `UPDATE media_assets SET ${columns},edit_revision=edit_revision+1 WHERE id=@photo`,
        { photo, edit: version?.id ?? null },
      );
      await db.run('UPDATE statues SET updated_at=@now WHERE id=@statue', { statue, now });
    });
  } finally {
    processing--;
  }
}
