import { expect, test, type Page } from '@playwright/test';
import { initialFields } from '../src/lib/model';

const headers = { origin: 'http://127.0.0.1:4177' };
async function fixture(page: Page) {
  await page.goto('/admin');
  await page.getByLabel('Local passphrase').fill('test-fixture-passphrase-only');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();
  const id = crypto.randomUUID(),
    potentialId = crypto.randomUUID();
  const title = 'REFERENCE QA ' + crypto.randomUUID();
  const api = '/api/admin/statues/' + id;
  const potentialPath = '/admin/potential/' + potentialId;
  expect(
    (
      await page.request.post('/admin/new', {
        headers: { ...headers, accept: 'text/html' },
        form: { id },
        maxRedirects: 0,
      })
    ).status(),
  ).toBe(303);
  const fields = {
    ...initialFields,
    title,
    short_summary: 'Owner summary',
    web_description: 'Owner website description',
    instagram_caption: 'Owner Instagram caption',
    private_notes: 'Owner private notes',
    sculptor: 'Owner sculptor',
    unveiling: 'Owner date',
    plaque: 'Owner plaque',
    address: 'Owner address',
    city: 'London',
    region: 'Owner region',
    country: 'United Kingdom',
    postal_code: 'Owner postcode',
    google_maps_url: 'https://www.google.com/maps/search/?api=1&query=51.51,-0.12',
    latitude: 51.51,
    longitude: -0.12,
    editorial_status: 'draft',
    visit_status: 'visited',
    sources: [
      {
        title: 'Owner source',
        url: 'https://example.org/owner',
        notes: 'Owner source note',
        checked: '2026-11-27',
      },
    ],
  };
  expect((await page.request.patch(api, { headers, data: { revision: 0, fields } })).status()).toBe(
    200,
  );
  const potentialForm = {
    id: potentialId,
    revision: '',
    name: title,
    city: 'London',
    country: 'United Kingdom',
    location: 'Research address',
    maps_url: 'https://www.google.com/maps/search/?api=1&query=51.5,-0.1',
    latitude: '51.5',
    longitude: '-0.1',
    pin_checked: 'on',
    status: 'to_visit',
    source_url: 'https://example.org/private-reference-source',
    notes: 'PRIVATE RESEARCH NEEDLE ' + potentialId,
    images: JSON.stringify([
      {
        id: crypto.randomUUID(),
        image_url: 'https://images.example.test/reference.jpg',
        source_url: 'https://example.org/private-image-source',
        credit: 'Research photographer',
        reuse_notes: 'Research reference only; permission unknown',
      },
    ]),
  };
  const response = await page.request.post('/admin/potential/new', {
    headers,
    form: potentialForm,
    maxRedirects: 0,
  });
  expect(await response.json()).toMatchObject({ type: 'redirect', status: 303 });
  return {
    id,
    api,
    title,
    fields,
    potentialId,
    potentialPath,
    potentialForm,
    path: '/admin/statues/' + id,
    refApi: api + '/potential-reference',
  };
}

test('suggestions, search and live reference linking preserve all statue fields and media', async ({
  page,
}) => {
  await page.route('https://images.example.test/**', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aG1cAAAAASUVORK5CYII=',
        'base64',
      ),
    }),
  );
  const f = await fixture(page);
  const before = await (await page.request.get(f.api)).json();
  await page.goto(f.path);
  const panel = page.getByRole('region', { name: 'Potential statue reference', exact: true });
  await expect(panel.getByRole('heading', { name: 'Suggested matches' })).toBeVisible();
  await panel.getByRole('button', { name: 'View research for ' + f.title, exact: true }).click();
  await expect(panel.getByText(f.potentialForm.notes, { exact: true })).toBeVisible();
  await expect(panel.getByText('Research address', { exact: true })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'Research source ↗' })).toHaveAttribute(
    'href',
    f.potentialForm.source_url,
  );
  await panel.getByRole('button', { name: 'Link this potential record', exact: true }).click();
  await expect(panel.getByRole('status')).toContainText(
    'Research linked. Statue fields were not changed.',
  );
  expect(await (await page.request.get(f.api)).json()).toEqual(before);
  await page.reload();
  await expect(panel.getByText(f.potentialForm.notes, { exact: true })).toBeVisible();
  const update = await page.request.post(f.potentialPath, {
    headers,
    form: {
      ...f.potentialForm,
      revision: '0',
      location: 'Updated research location',
      notes: 'LATEST PRIVATE RESEARCH',
      images: f.potentialForm.images,
    },
    maxRedirects: 0,
  });
  expect(await update.json()).toMatchObject({ type: 'redirect', status: 303 });
  await panel.getByRole('button', { name: 'Refresh research', exact: true }).click();
  await expect(panel.getByText('LATEST PRIVATE RESEARCH', { exact: true })).toBeVisible();
  await expect(panel.getByText('Updated research location', { exact: true })).toBeVisible();
  expect(
    await (
      await page.request.post(f.potentialPath, {
        headers,
        form: {
          ...f.potentialForm,
          revision: '1',
          notes: 'LATEST PRIVATE RESEARCH — UPDATED ON FOCUS',
        },
        maxRedirects: 0,
      })
    ).json(),
  ).toMatchObject({ type: 'redirect', status: 303 });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(
    panel.getByText('LATEST PRIVATE RESEARCH — UPDATED ON FOCUS', { exact: true }),
  ).toBeVisible();
  expect(await (await page.request.get(f.api)).json()).toEqual(before);
  await expect(page.getByLabel('Website description', { exact: true })).toHaveValue(
    'Owner website description',
  );
  await panel.getByRole('button', { name: 'Change linked record' }).click();
  await panel
    .getByLabel('Search potential records', { exact: true })
    .fill('LATEST PRIVATE RESEARCH');
  await expect(
    panel.getByRole('button', { name: 'View research for ' + f.title, exact: true }),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Close record search' }).click();
  page.once('dialog', (dialog) => dialog.dismiss());
  await panel.getByRole('button', { name: 'Remove research link' }).click();
  expect((await (await page.request.get(f.refApi)).json()).id).toBe(f.potentialId);
  await panel.screenshot({
    path:
      'test-results/potential-reference-' + test.info().project.name.replaceAll(' ', '-') + '.png',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  page.once('dialog', (dialog) => dialog.accept());
  await panel.getByRole('button', { name: 'Remove research link' }).click();
  await expect(panel.getByText('Research link removed. Both records were kept.')).toBeVisible();
  expect(await (await page.request.get(f.refApi)).json()).toBeNull();
  expect(await (await page.request.get(f.api)).json()).toEqual(before);
  expect((await page.request.get('/api/admin/potential/' + f.potentialId)).status()).toBe(200);
});

test('catalogue stages follow linked publication while research stays out of public pages and feeds', async ({
  page,
  request,
}) => {
  const f = await fixture(page);
  async function catalogue(stage: string) {
    await page.goto('/admin/potential');
    await page.getByLabel('Search potential statues').fill(f.potentialId);
    await page.getByText('More filters', { exact: true }).click();
    await page.getByRole('combobox', { name: 'Catalogue stage', exact: true }).selectOption(stage);
    await expect(page.locator('.records li')).toHaveCount(1);
  }
  await catalogue('active_potential');
  expect(
    (
      await page.request.patch(f.refApi, {
        headers,
        data: { potential_id: f.potentialId, expected_potential_id: null },
      })
    ).status(),
  ).toBe(200);
  await catalogue('draft');
  await expect(page.locator('.records li')).toContainText('In draft');
  await page.goto(f.potentialPath);
  await expect(page.getByRole('region', { name: 'Catalogue links' })).toContainText('In draft');
  await expect(
    page
      .getByRole('region', { name: 'Catalogue links' })
      .getByRole('link', { name: f.title, exact: true }),
  ).toHaveAttribute('href', f.path);
  const publication = await page.request.post(f.api + '/publication', {
    headers,
    data: { revision: 1, action: 'publish', waivePhoto: true },
  });
  expect(publication.status()).toBe(200);
  const published = await publication.json();
  await catalogue('published');
  await expect(page.locator('.records li')).toContainText('Already published');
  const potential = await (await page.request.get('/api/admin/potential/' + f.potentialId)).json();
  expect(potential.status).toBe('to_visit');
  for (const path of ['/', '/rss.xml', '/statues/' + published.slug]) {
    const text = await (await request.get(path)).text();
    for (const privateText of [
      f.potentialId,
      'PRIVATE RESEARCH NEEDLE',
      'private-reference-source',
      'private-image-source',
      'Research photographer',
    ])
      expect(text).not.toContain(privateText);
  }
  expect(
    (
      await page.request.post(f.api + '/publication', {
        headers,
        data: { revision: published.revision, action: 'unpublish', waivePhoto: false },
      })
    ).status(),
  ).toBe(200);
  await catalogue('draft');
  const row = await (await page.request.get(f.api)).json();
  expect(
    (
      await page.request.delete(f.api, {
        headers,
        data: { revision: row.statue.revision, confirmed: true },
      })
    ).status(),
  ).toBe(200);
  await catalogue('active_potential');
  expect((await page.request.get('/api/admin/potential/' + f.potentialId)).status()).toBe(200);
});

test('research links enforce authentication, origin, one link per statue and stale-change protection', async ({
  page,
  request,
}) => {
  const f = await fixture(page);
  let before = await (await page.request.get(f.api)).json();
  const data = { potential_id: f.potentialId, expected_potential_id: null };
  expect((await request.get('/api/admin/potential-lookup?q=research')).status()).toBe(401);
  expect((await request.get('/api/admin/potential/' + f.potentialId)).status()).toBe(401);
  expect((await request.get(f.refApi)).status()).toBe(401);
  expect((await request.patch(f.refApi, { headers, data })).status()).toBe(401);
  expect(
    (
      await page.request.patch(f.refApi, { headers: { origin: 'https://example.org' }, data })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.patch(f.refApi, {
        headers,
        data: { ...data, potential_id: crypto.randomUUID() },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.patch(f.refApi, { headers, data: { potential_ids: [f.potentialId] } })
    ).status(),
  ).toBe(422);
  const concurrent = await Promise.all([
    page.request.patch(f.api, {
      headers,
      data: {
        revision: 1,
        fields: { ...f.fields, private_notes: 'Owner edit saved while linking research' },
      },
    }),
    page.request.patch(f.refApi, { headers, data }),
  ]);
  expect(concurrent.map((response) => response.status())).toEqual([200, 200]);
  before = await (await page.request.get(f.api)).json();
  expect(before.statue.private_notes).toBe('Owner edit saved while linking research');
  expect(
    (
      await page.request.patch(f.refApi, {
        headers,
        data: { potential_id: null, expected_potential_id: null },
      })
    ).status(),
  ).toBe(409);
  const otherId = crypto.randomUUID();
  expect(
    await (
      await page.request.post('/admin/potential/new', {
        headers,
        form: { ...f.potentialForm, id: otherId, name: 'Second research record' },
        maxRedirects: 0,
      })
    ).json(),
  ).toMatchObject({ type: 'redirect', status: 303 });
  expect(
    (
      await page.request.patch(f.refApi, {
        headers,
        data: { potential_id: otherId, expected_potential_id: f.potentialId },
      })
    ).status(),
  ).toBe(200);
  expect((await (await page.request.get(f.refApi)).json()).id).toBe(otherId);
  expect(
    (
      await page.request.patch(f.refApi, {
        headers,
        data: { potential_id: f.potentialId, expected_potential_id: f.potentialId },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await page.request.delete('/api/admin/potential/' + otherId, {
        headers,
        data: { revision: 0, confirmed: true },
      })
    ).status(),
  ).toBe(200);
  expect(await (await page.request.get(f.refApi)).json()).toBeNull();
  expect(await (await page.request.get(f.api)).json()).toEqual(before);
});
