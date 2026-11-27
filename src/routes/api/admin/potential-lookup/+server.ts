import { json, type RequestHandler } from '@sveltejs/kit';
import { listPotential } from '$lib/server/potential';
import { potentialMatches } from '$lib/potential-reference';

export const GET: RequestHandler = async ({ url }) =>
  json(
    potentialMatches(await listPotential(), {
      q: (url.searchParams.get('q') ?? '').slice(0, 300),
      title: (url.searchParams.get('title') ?? '').slice(0, 160),
      city: (url.searchParams.get('city') ?? '').slice(0, 100),
      country: (url.searchParams.get('country') ?? '').slice(0, 100),
    }),
  );
