import { error } from '@sveltejs/kit';
import { database, writeLock } from './db';
import { getPotential } from './potential';
import {
  catalogueStage,
  type LinkedStatue,
  type PotentialReference,
} from '$lib/potential-reference';

export async function potentialLinkSummary(potential: string) {
  const linked_statues = await database().all<LinkedStatue>(
    'SELECT l.potential_id,s.id,s.title,s.web_status FROM statue_potential_links l JOIN statues s ON s.id=l.statue_id WHERE l.potential_id=@potential ORDER BY s.title,s.id',
    { potential },
  );
  return { linked_statues, catalogue_stage: catalogueStage(linked_statues) };
}

export async function getPotentialReference(statue: string): Promise<PotentialReference> {
  const [row] = await database().all<{ potential_id: string }>(
    'SELECT potential_id FROM statue_potential_links WHERE statue_id=@statue',
    { statue },
  );
  if (!row) return null;
  try {
    return await getPotential(row.potential_id);
  } catch (cause) {
    if ((cause as { status?: number }).status === 404) return null;
    throw cause;
  }
}

export async function setPotentialReference(
  statue: string,
  potential: string | null,
  expected: string | null,
) {
  await database().write(async (db) => {
    if (potential) {
      if (
        !(
          await db.all(`SELECT id FROM potential_statues ${writeLock} WHERE id=@potential`, {
            potential,
          })
        ).length
      )
        error(404, 'Potential statue not found.');
    }
    if (!(await db.all(`SELECT id FROM statues ${writeLock} WHERE id=@statue`, { statue })).length)
      error(404, 'Statue not found.');
    const [row] = await db.all<{ potential_id: string }>(
      `SELECT potential_id FROM statue_potential_links ${writeLock} WHERE statue_id=@statue`,
      { statue },
    );
    if ((row?.potential_id.toLowerCase() ?? null) !== expected)
      error(
        409,
        'The research link changed in another tab. Refresh the research before changing it.',
      );
    await db.run('DELETE FROM statue_potential_links WHERE statue_id=@statue', { statue });
    if (potential)
      await db.run(
        'INSERT INTO statue_potential_links (statue_id,potential_id,updated_at) VALUES (@statue,@potential,@now)',
        { statue, potential, now: new Date().toISOString() },
      );
  });
  return getPotentialReference(statue);
}
