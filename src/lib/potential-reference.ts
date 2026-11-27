import type { PotentialStatue } from './potential';
import { matchesSearch, normalizeSearch, searchText, samePlace } from './record-lists';

export const catalogueStages = {
  active_potential: 'Active potential',
  draft: 'In draft',
  published: 'Already published',
} as const;
export type CatalogueStage = keyof typeof catalogueStages;
export type LinkedStatue = {
  potential_id: string;
  id: string;
  title: string;
  web_status: 'unpublished' | 'published' | 'hidden';
};
export type PotentialCatalogueRow = PotentialStatue & {
  catalogue_stage: CatalogueStage;
  linked_statues: LinkedStatue[];
};
export type PotentialReference = PotentialStatue | null;
export type PotentialMatch = Pick<
  PotentialCatalogueRow,
  'id' | 'name' | 'city' | 'country' | 'location' | 'status' | 'catalogue_stage'
> & { reason: string };
export function catalogueStage(links: LinkedStatue[]): CatalogueStage {
  return links.some((row) => row.web_status === 'published')
    ? 'published'
    : links.length
      ? 'draft'
      : 'active_potential';
}
const stopWords = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'dog',
  'dogs',
  'statue',
  'statues',
  'sculpture',
  'memorial',
]);
function words(value: string) {
  return (
    normalizeSearch(value)
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((word) => word.length > 1 && !stopWords.has(word)) ?? []
  );
}
export function potentialMatches(
  rows: PotentialCatalogueRow[],
  query: { q: string; title: string; city: string; country: string },
) {
  const terms = new Set(words(query.title));
  const matches = rows
    .map((row) => {
      const nameTerms = new Set(words(row.name));
      const overlap = [...terms].filter((term) => nameTerms.has(term)).length;
      const exact = query.title.trim() && samePlace(row.name, query.title);
      const city = Boolean(query.city.trim()) && samePlace(row.city, query.city);
      const country = Boolean(query.country.trim()) && samePlace(row.country, query.country);
      const score = (exact ? 100 : overlap * 15) + (city ? 6 : 0) + (country ? 1 : 0);
      return {
        row,
        score,
        reason:
          exact || overlap
            ? city
              ? 'Matching name and city'
              : 'Matching name'
            : city
              ? 'Same city'
              : '',
      };
    })
    .filter((item) =>
      query.q.trim()
        ? matchesSearch(searchText(item.row), query.q)
        : item.row.status !== 'archived' && Boolean(item.reason),
    )
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name));
  return {
    total: matches.length,
    matches: matches.slice(0, query.q.trim() ? 20 : 5).map(({ row, reason }): PotentialMatch => ({
      id: row.id,
      name: row.name,
      city: row.city,
      country: row.country,
      location: row.location,
      status: row.status,
      catalogue_stage: row.catalogue_stage,
      reason,
    })),
  };
}
