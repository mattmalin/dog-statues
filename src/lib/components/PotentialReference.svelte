<script lang="ts">
  import { onMount } from 'svelte';
  import { message, RequestError, send } from '$lib/client';
  import { potentialStatuses, type PotentialStatue } from '$lib/potential';
  import {
    catalogueStages,
    type PotentialMatch,
    type PotentialReference,
  } from '$lib/potential-reference';
  import { researchUrl } from '$lib/potential';
  let {
    statueId,
    title,
    city,
    country,
    initialReference,
    locked,
    busy = $bindable(false),
  }: {
    statueId: string;
    title: string;
    city: string;
    country: string;
    initialReference: PotentialReference;
    locked: boolean;
    busy: boolean;
  } = $props();
  const start = () => initialReference;
  let reference = $state(start());
  let selected = $state<PotentialStatue | null>(null);
  let choosing = $state(!start());
  let search = $state('');
  let matches = $state<PotentialMatch[]>([]);
  let total = $state(0);
  let searching = $state(false);
  let reading = $state(false);
  let error = $state('');
  let notice = $state('');
  let ready = $state(false);
  let readVersion = 0;
  const api = $derived('/api/admin/statues/' + statueId + '/potential-reference');
  const displayed = $derived(selected ?? reference);
  const savedDate = (value: string) =>
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Europe/London',
    }).format(new Date(value));
  async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
    const result = await fetch(url, { cache: 'no-store', signal });
    const data = await result.json();
    if (!result.ok)
      throw new RequestError(result.status, data?.message || 'Could not load the research.');
    return data;
  }
  async function refreshLinked() {
    if (busy || locked) return;
    const version = ++readVersion;
    reading = true;
    error = '';
    try {
      const latest = await read<PotentialReference>(api);
      if (version !== readVersion) return;
      reference = latest;
      if (!latest && !selected) choosing = true;
    } catch (cause) {
      if (version === readVersion) error = message(cause);
    } finally {
      if (version === readVersion) reading = false;
    }
  }
  async function preview(id: string) {
    const version = ++readVersion;
    reading = true;
    error = '';
    notice = '';
    try {
      const row = await read<PotentialStatue>('/api/admin/potential/' + id);
      if (version === readVersion) selected = row;
    } catch (cause) {
      if (version === readVersion) error = message(cause);
    } finally {
      if (version === readVersion) reading = false;
    }
  }
  async function link(next: PotentialStatue | null) {
    if (busy || locked || reading) return;
    if (
      !next &&
      !confirm('Remove this research link? Both records and all statue fields will be kept.')
    )
      return;
    if (
      next &&
      reference &&
      !confirm('Replace the linked research record? All statue fields will be kept.')
    )
      return;
    busy = true;
    error = '';
    notice = '';
    try {
      reference = await send<PotentialReference>(api, 'PATCH', {
        potential_id: next?.id ?? null,
        expected_potential_id: reference?.id ?? null,
      });
      selected = null;
      choosing = !reference;
      search = '';
      notice = reference
        ? 'Research linked. Statue fields were not changed.'
        : 'Research link removed. Both records were kept.';
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
  onMount(() => {
    ready = true;
    const focus = () => {
      if (reference) void refreshLinked();
    };
    window.addEventListener('focus', focus);
    return () => {
      ++readVersion;
      window.removeEventListener('focus', focus);
    };
  });
  $effect(() => {
    if (!ready || !choosing) return;
    const query = new URLSearchParams({ q: search, title, city, country });
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      searching = true;
      try {
        const result = await read<{ matches: PotentialMatch[]; total: number }>(
          '/api/admin/potential-lookup?' + query,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          matches = result.matches;
          total = result.total;
        }
      } catch (cause) {
        if (!controller.signal.aborted) error = message(cause);
      } finally {
        if (!controller.signal.aborted) searching = false;
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  });
</script>

<section
  class="panel reference-panel"
  id="potential-reference"
  aria-labelledby="potential-reference-heading"
>
  <h2 id="potential-reference-heading">Potential statue reference</h2>
  <p class="hint">
    Private reference only. Linking shows the latest saved research; it does not copy or replace any
    statue fields, photos or videos.
  </p>
  <fieldset disabled={!ready || busy || locked}>
    {#if reference}
      <p>
        Linked to <a href={'/admin/potential/' + reference.id} target="_blank" rel="noopener"
          >{reference.name}</a
        >
      </p>
      <div class="button-row">
        <button
          type="button"
          class="secondary"
          onclick={() => {
            choosing = !choosing;
            selected = null;
          }}>{choosing ? 'Close record search' : 'Change linked record'}</button
        >
        <button type="button" class="secondary" disabled={reading} onclick={refreshLinked}
          >Refresh research</button
        >
        <button type="button" class="secondary" disabled={reading} onclick={() => link(null)}
          >Remove research link</button
        >
      </div>
    {/if}
    {#if choosing}
      <label
        >Search potential records<input
          type="search"
          maxlength="300"
          placeholder="Name, place, notes, sources or image details"
          bind:value={search}
        /></label
      >
      <h3>{search.trim() ? 'Search results' : 'Suggested matches'}</h3>
      <p class="hint">
        {search.trim()
          ? `${total} matching records. Showing up to 20; refine your search for more.`
          : 'Suggestions use the statue name and location. Choose a record to read it before linking.'}
      </p>
      {#if searching}<p role="status">Searching research…</p>{/if}
      <ul class="reference-results">
        {#each matches as match (match.id)}
          <li>
            <div>
              <strong>{match.name}</strong><small
                >{[match.city, match.country].filter(Boolean).join(', ')}</small
              ><small
                >{catalogueStages[match.catalogue_stage]} · {potentialStatuses[
                  match.status
                ]}{!search.trim() && match.reason ? ' · ' + match.reason : ''}</small
              >
            </div>
            <button
              type="button"
              class="secondary"
              disabled={reading}
              aria-label={'View research for ' + match.name}
              onclick={() => preview(match.id)}>View research</button
            >
          </li>
        {/each}
      </ul>
      {#if !searching && !matches.length}<p>
          No matching records. Try another name, place or research term.
        </p>{/if}
    {/if}
    {#if selected}
      <div class="button-row">
        <button type="button" disabled={reading} onclick={() => link(selected)}
          >{reference ? 'Replace linked potential record' : 'Link this potential record'}</button
        >
        <button type="button" class="secondary" onclick={() => (selected = null)}
          >Close research preview</button
        >
        <button
          type="button"
          class="secondary"
          disabled={reading}
          onclick={() => selected && preview(selected.id)}>Refresh selected research</button
        >
      </div>
    {/if}
  </fieldset>
  {#if reading}<p role="status">Loading latest research…</p>{/if}
  {#if error}<p role="alert" class="error">{error}</p>{/if}
  {#if notice}<p role="status">{notice}</p>{/if}
  {#if displayed}
    <article class="research-reference" aria-label="Research reference details">
      <h3>{displayed.name}</h3>
      <p>
        {potentialStatuses[displayed.status]} · Last saved
        <time datetime={displayed.updated_at}>{savedDate(displayed.updated_at)}</time>
      </p>
      <dl>
        <dt>Location</dt>
        <dd>{displayed.location || 'Not recorded'}</dd>
        <dt>City</dt>
        <dd>{displayed.city || 'Not recorded'}</dd>
        <dt>Country</dt>
        <dd>{displayed.country || 'Not recorded'}</dd>
        <dt>Coordinates</dt>
        <dd>
          {displayed.latitude !== null && displayed.longitude !== null
            ? displayed.latitude + ', ' + displayed.longitude
            : 'Not recorded'}
        </dd>
        <dt>Pin check</dt>
        <dd>{displayed.pin_checked ? 'Pin checked' : 'Pin to check'}</dd>
      </dl>
      <div class="button-row">
        {#if displayed.maps_url}<a
            href={displayed.maps_url}
            target="_blank"
            rel="noopener noreferrer">Google Maps pin ↗</a
          >{/if}
        {#if displayed.source_url && researchUrl(displayed.source_url)}<a
            href={displayed.source_url}
            target="_blank"
            rel="noopener noreferrer">Research source ↗</a
          >{/if}
        <a href={'/admin/potential/' + displayed.id} target="_blank" rel="noopener"
          >Open potential record ↗</a
        >
      </div>
      <h4>Research notes</h4>
      <p class="research-notes">{displayed.notes || 'No research notes saved.'}</p>
      {#if displayed.images.length}<h4>Reference images</h4>
        <p class="hint">
          Research references only. These are not statue uploads or publication permissions.
        </p>
        <ul class="reference-images">
          {#each displayed.images as image (image.id)}<li>
              <a href={image.source_url} target="_blank" rel="noopener noreferrer"
                ><img
                  src={image.image_url}
                  alt={displayed.name + ' — research reference'}
                  loading="lazy"
                  referrerpolicy="no-referrer"
                />Source page ↗</a
              >
              {#if image.credit}<p>{image.credit}</p>{/if}{#if image.reuse_notes}<p
                  class="research-notes"
                >
                  {image.reuse_notes}
                </p>{/if}
            </li>{/each}
        </ul>
      {/if}
    </article>
  {/if}
</section>

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  .reference-results,
  .reference-images {
    list-style: none;
    padding: 0;
  }
  .reference-results li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.8rem;
    padding: 0.8rem 0;
    border-bottom: 1px solid var(--line);
  }
  small {
    display: block;
  }
  .research-reference {
    border-top: 1px solid var(--line);
    margin-top: 1rem;
    overflow-wrap: anywhere;
  }
  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.5rem 1rem;
  }
  dd {
    margin: 0;
  }
  .research-notes {
    white-space: pre-wrap;
  }
  .reference-images {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 1rem;
  }
  .reference-images img {
    display: block;
    max-width: 100%;
    max-height: 240px;
    object-fit: contain;
  }
  @media (max-width: 620px) {
    .reference-results li {
      align-items: start;
      flex-direction: column;
    }
  }
</style>
