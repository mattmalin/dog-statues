import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { initialFields } from '../src/lib/model';
import { defaultAdjustments } from '../src/lib/photo-adjustments';
import { editPixels } from '../src/lib/photo-pixels';
import { createHmac } from 'node:crypto';

const headers = { origin: 'http://127.0.0.1:4177' };
const settings = () => structuredClone(defaultAdjustments);
async function fixture(page: Page) {
  await page.goto('/admin');
  await page.getByLabel('Local passphrase').fill('test-fixture-passphrase-only');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();
  const id = crypto.randomUUID(),
    photo = crypto.randomUUID(),
    api = '/api/admin/statues/' + id;
  expect(
    (
      await page.request.post('/admin/new', {
        headers: { ...headers, accept: 'text/html' },
        form: { id },
        maxRedirects: 0,
      })
    ).status(),
  ).toBe(303);
  expect(
    (
      await page.request.patch(api, {
        headers,
        data: {
          revision: 0,
          fields: {
            ...initialFields,
            title: 'Photo edit QA ' + id,
            web_description: 'Owner description',
            city: 'London',
            country: 'United Kingdom',
          },
        },
      })
    ).status(),
  ).toBe(200);
  const data = Buffer.alloc(120 * 80 * 3);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 120; x++) {
      const i = (y * 120 + x) * 3;
      data[i] = 40 + x;
      data[i + 1] = 40 + y;
      data[i + 2] = 120;
    }
  const original = await sharp(data, { raw: { width: 120, height: 80, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer();
  const path = api + '/photos/' + photo;
  expect(
    (
      await page.request.put(path, {
        headers: { ...headers, 'x-photo-name': 'Editing.jpg' },
        data: original,
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.patch(path, {
        headers,
        data: {
          action: 'details',
          alt_text: 'Owner alt text',
          credit: 'Owner photographer',
          rights_status: 'approved',
        },
      })
    ).status(),
  ).toBe(200);
  const published = await (
    await page.request.post(api + '/publication', {
      headers,
      data: { revision: 1, action: 'publish', waivePhoto: false },
    })
  ).json();
  return { id, photo, api, path, original, slug: published.slug, revision: published.revision };
}
async function save(
  page: Page,
  path: string,
  revision: number,
  destination: string,
  next: ReturnType<typeof settings> | null,
) {
  return page.request.post(path + '/render', {
    headers,
    data: { revision, destination, settings: next },
  });
}

test('photo pixel controls change light and colour and preserve orientation/crop geometry', () => {
  const grey = new Uint8Array([100, 100, 100, 255, 140, 140, 140, 255]);
  expect([...editPixels(grey, 2, 1, settings()).data]).toEqual([...grey]);
  expect(editPixels(grey, 2, 1, { ...settings(), brightness: 50 }).data[0]).toBeGreaterThan(100);
  expect(editPixels(grey, 2, 1, { ...settings(), gamma: 2 }).data[0]).toBeGreaterThan(100);
  expect(editPixels(grey, 2, 1, { ...settings(), contrast: 50 }).data[0]).toBeLessThan(100);
  const red = new Uint8Array([200, 30, 20, 255]);
  const desaturated = editPixels(red, 1, 1, { ...settings(), saturation: -100 }).data;
  expect(desaturated[0]).toBe(desaturated[1]);
  expect(desaturated[1]).toBe(desaturated[2]);
  const warm = editPixels(grey, 2, 1, { ...settings(), warmth: 100 }).data;
  expect(warm[0]).toBeGreaterThan(warm[2]);
  expect(editPixels(grey, 2, 1, { ...settings(), shadows: 100 }).data[0]).toBeGreaterThan(100);
  expect(editPixels(grey, 2, 1, { ...settings(), highlights: -100 }).data[0]).toBeLessThan(100);
  const rotated = editPixels(grey, 2, 1, { ...settings(), rotation: 90 });
  expect([rotated.width, rotated.height]).toEqual([1, 2]);
  expect(rotated.data[0]).toBe(100);
  expect(editPixels(grey, 2, 1, { ...settings(), flip_horizontal: true }).data[0]).toBe(140);
  const vertical = editPixels(grey, 1, 2, { ...settings(), flip_vertical: true });
  expect(vertical.data[0]).toBe(140);
  const edge = new Uint8Array(3 * 3 * 4).fill(100);
  for (let i = 3; i < edge.length; i += 4) edge[i] = 255;
  edge[16] = 180;
  expect(editPixels(edge, 3, 3, { ...settings(), sharpness: 100 }).data[16]).toBeGreaterThan(180);
  const cropped = editPixels(new Uint8Array(20 * 10 * 4).fill(128), 20, 10, {
    ...settings(),
    crop: { x: 50, y: 50, width: 50, height: 100 },
  });
  expect([cropped.width, cropped.height]).toEqual([10, 10]);
});

test('phone photo editor previews, compares and saves privately until publication, with original reset', async ({
  page,
  request,
}) => {
  const f = await fixture(page);
  const published = await (await request.get('/media/' + f.photo)).body();
  await page.goto('/admin/statues/' + f.id);
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit photo', exact: true });
  const saveButton = dialog.getByRole('button', { name: 'Save website version', exact: true });
  await expect(saveButton).toBeEnabled();
  const canvas = dialog.getByTestId('photo-edited-canvas');
  const pixel = () =>
    canvas.evaluate((element) => [
      ...(element as HTMLCanvasElement).getContext('2d')!.getImageData(50, 30, 1, 1).data,
    ]);
  const before = await pixel();
  for (const [label, value] of [
    ['Brightness', '35'],
    ['Gamma', '1.3'],
    ['Contrast', '15'],
    ['Saturation', '20'],
    ['Warmth', '25'],
    ['Shadows', '10'],
    ['Highlights', '-10'],
    ['Sharpness', '15'],
  ])
    await dialog.getByRole('slider', { name: label, exact: true }).fill(value);
  await expect(saveButton).toBeEnabled();
  await expect.poll(pixel).not.toEqual(before);
  const compare = dialog.getByRole('button', { name: 'Hold Before to compare' });
  await compare.focus();
  await page.keyboard.down('Space');
  await expect(dialog.getByTestId('photo-original-canvas')).toBeVisible();
  await page.keyboard.up('Space');
  await expect(canvas).toBeVisible();
  await dialog.getByText('Crop and orientation', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await dialog.getByLabel('Flip horizontally', { exact: true }).check();
  await dialog.getByRole('slider', { name: /Straighten/ }).fill('3');
  await dialog.getByRole('combobox', { name: 'Crop preset', exact: true }).selectOption('1:1');
  await expect(saveButton).toBeEnabled();
  await dialog.screenshot({
    path: 'test-results/photo-editor-' + test.info().project.name.replaceAll(' ', '-') + '.png',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await saveButton.click();
  await expect(dialog).toHaveCount(0);
  const row = await (await page.request.get(f.api)).json(),
    photo = row.photos[0];
  expect(photo.web_edit_id).toBeTruthy();
  expect(photo.instagram_edit_id).toBeNull();
  expect(photo.edit_revision).toBe(1);
  expect(photo.web_edit.width).toBe(photo.web_edit.height);
  expect(photo.alt_text).toBe('Owner alt text');
  expect(photo.credit).toBe('Owner photographer');
  expect(photo.rights_status).toBe('approved');
  const draft = await (await page.request.get(f.path + '?size=web')).body();
  expect(draft.equals(published)).toBe(false);
  expect((await (await request.get('/media/' + f.photo)).body()).equals(published)).toBe(true);
  expect(
    (await (await request.get('/media/' + f.photo + '?v=' + photo.web_edit_id)).body()).equals(
      published,
    ),
  ).toBe(true);
  expect(
    (await (await page.request.get(f.path + '?size=web&target=instagram')).body()).equals(
      published,
    ),
  ).toBe(true);
  expect(
    (await (await page.request.get(f.path + '?size=original')).body()).equals(f.original),
  ).toBe(true);
  expect((await request.get(f.path + '/render')).status()).toBe(401);
  expect(
    (
      await page.request.post(f.api + '/publication', {
        headers,
        data: { revision: f.revision, action: 'publish', waivePhoto: false },
      })
    ).status(),
  ).toBe(200);
  expect((await (await request.get('/media/' + f.photo)).body()).equals(draft)).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  await expect(dialog.getByRole('slider', { name: 'Brightness', exact: true })).toHaveValue('35');
  await dialog
    .getByRole('combobox', { name: 'Version to use', exact: true })
    .selectOption('original');
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(dialog).toHaveCount(0);
  expect((await (await page.request.get(f.api)).json()).photos[0].web_edit_id).toBeNull();
  expect((await (await request.get('/media/' + f.photo)).body()).equals(draft)).toBe(true);
  const current = await (await page.request.get(f.api)).json();
  await page.request.post(f.api + '/publication', {
    headers,
    data: { revision: current.statue.revision, action: 'publish', waivePhoto: false },
  });
  expect((await (await request.get('/media/' + f.photo)).body()).equals(published)).toBe(true);
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  await expect(saveButton).toBeEnabled();
  await dialog.getByRole('combobox', { name: 'Save for', exact: true }).selectOption('instagram');
  await dialog.getByRole('slider', { name: 'Gamma', exact: true }).fill('1.5');
  await dialog.getByRole('button', { name: 'Save Instagram version', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const instagramOnly = (await (await page.request.get(f.api)).json()).photos[0];
  expect(instagramOnly.web_edit_id).toBeNull();
  expect(instagramOnly.instagram_edit_id).toBeTruthy();
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  await expect(saveButton).toBeEnabled();
  await dialog.getByRole('combobox', { name: 'Save for', exact: true }).selectOption('both');
  await dialog.getByRole('slider', { name: 'Contrast', exact: true }).fill('20');
  await dialog.getByRole('button', { name: 'Save for website and Instagram', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const both = (await (await page.request.get(f.api)).json()).photos[0];
  expect(both.web_edit_id).toBe(both.instagram_edit_id);
  expect(both.web_edit_id).toBeTruthy();
  expect((await (await request.get('/media/' + f.photo)).body()).equals(published)).toBe(true);
});

test('separate destination versions, immutable Instagram links, stale edits and failed saves are protected', async ({
  page,
  request,
}) => {
  const f = await fixture(page),
    baseline = await (await request.get('/media/' + f.photo)).body();
  expect(
    (
      await request.post(f.path + '/render', {
        headers,
        data: { revision: 0, destination: 'both', settings: settings() },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await page.request.post(f.path + '/render', {
        headers: { origin: 'https://example.org' },
        data: { revision: 0, destination: 'website', settings: settings() },
      })
    ).status(),
  ).toBe(403);
  expect((await save(page, f.path, 0, 'website', { ...settings(), gamma: 0 })).status()).toBe(422);
  expect(
    (
      await save(page, f.path, 0, 'website', {
        ...settings(),
        crop: { x: 50, y: 50, width: 101, height: 50 },
      })
    ).status(),
  ).toBe(422);
  expect((await save(page, f.path, 0, 'website', { ...settings(), brightness: 30 })).status()).toBe(
    200,
  );
  expect(
    (await save(page, f.path, 0, 'instagram', { ...settings(), brightness: -30 })).status(),
  ).toBe(409);
  expect(
    (await save(page, f.path, 1, 'instagram', { ...settings(), brightness: -30 })).status(),
  ).toBe(200);
  let photo = (await (await page.request.get(f.api)).json()).photos[0];
  const oldInstagramId = photo.instagram_edit_id;
  expect(photo.web_edit_id).not.toBe(oldInstagramId);
  const website = await (await page.request.get(f.path + '?size=web')).body(),
    instagram = await (await page.request.get(f.path + '?size=web&target=instagram')).body();
  expect(website.equals(instagram)).toBe(false);
  expect((await (await request.get('/media/' + f.photo)).body()).equals(baseline)).toBe(true);
  const expires = Date.now() + 60000,
    crop = '50,50,1';
  const sign = (edit: string) =>
    createHmac('sha256', 'atlas-test-instagram-token')
      .update(`instagram-image:${f.id}:${f.photo}:${expires}:${crop}:edit:${edit}`)
      .digest('hex');
  const signed =
    '/instagram-media/' +
    f.id +
    '/' +
    f.photo +
    '?' +
    new URLSearchParams({
      expires: String(expires),
      crop,
      edit: oldInstagramId,
      signature: sign(oldInstagramId),
    });
  const oldSigned = await request.get(signed);
  expect(oldSigned.status()).toBe(200);
  const oldBytes = await oldSigned.body();
  expect((await save(page, f.path, 2, 'both', { ...settings(), saturation: -100 })).status()).toBe(
    200,
  );
  photo = (await (await page.request.get(f.api)).json()).photos[0];
  expect(photo.web_edit_id).toBe(photo.instagram_edit_id);
  expect((await (await request.get(signed)).body()).equals(oldBytes)).toBe(true);
  expect(
    (
      await request.get(signed.replace('edit=' + oldInstagramId, 'edit=' + photo.instagram_edit_id))
    ).status(),
  ).toBe(404);
  const staleInstagram = await page.request.post(f.api + '/instagram', {
    headers,
    data: {
      photoIds: [f.photo],
      caption: 'Owner description\n\nLocation: London, United Kingdom',
      confirmPublic: true,
      edits: { [f.photo]: oldInstagramId },
    },
  });
  expect(staleInstagram.status()).toBe(409);
  await page.goto('/admin/statues/' + f.id);
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit photo', exact: true });
  await expect(dialog.getByRole('button', { name: 'Save website version' })).toBeEnabled();
  await dialog.getByRole('slider', { name: 'Brightness', exact: true }).fill('20');
  await page.route(
    '**' + f.path + '/render',
    (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Test save failure' }),
          })
        : route.continue(),
    { times: 1 },
  );
  await dialog.getByRole('button', { name: 'Save website version' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Test save failure');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save website version' })).toBeEnabled();
  expect((await (await page.request.get(f.api)).json()).photos[0].edit_revision).toBe(3);
  page.once('dialog', (dialog) => dialog.accept());
  await dialog.getByRole('button', { name: 'Cancel photo edits' }).click();
  await expect(dialog).toHaveCount(0);
  expect((await (await page.request.get(f.api)).json()).photos[0].edit_revision).toBe(3);
});
