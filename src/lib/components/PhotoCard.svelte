<script lang="ts">
  import type { Photo } from '$lib/model';
  import PhotoEditor from './PhotoEditor.svelte';

  let {
    photo,
    path,
    cover,
    first,
    last,
    busy,
    capture,
    onedit,
    onrendered,
    onediting,
    onsaving,
  }: {
    photo: Photo;
    path: string;
    cover: boolean;
    first: boolean;
    last: boolean;
    busy: boolean;
    capture: boolean;
    onedit: (
      action: 'details' | 'cover' | 'earlier' | 'later' | 'delete',
      details?: Partial<Pick<Photo, 'alt_text' | 'credit' | 'rights_status'>>,
    ) => Promise<boolean>;
    onrendered: (photos: Photo[]) => void;
    onediting: (open: boolean) => void;
    onsaving: (saving: boolean) => void;
  } = $props();
  let alt = $state('');
  let credit = $state('');
  let approved = $state(false);
  let open = $state(false);
  let editing = $state(false);
  let original = $state({ alt: '', credit: '', approved: false });

  function toggle() {
    if (!open) {
      alt = photo.alt_text;
      credit = photo.credit;
      approved = photo.rights_status === 'approved';
      original = { alt, credit, approved };
    }
    open = !open;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const nextRights =
      approved === original.approved ? photo.rights_status : approved ? 'approved' : 'private';
    if (
      await onedit('details', {
        alt_text: alt === original.alt ? undefined : alt,
        credit: credit === original.credit ? undefined : credit,
        rights_status: nextRights === photo.rights_status ? undefined : nextRights,
      })
    ) {
      open = false;
    }
  }
</script>

<li class="photo-card">
  <img
    src={path + (photo.edit_revision ? '?v=' + photo.edit_revision : '')}
    alt={photo.alt_text || ''}
  />
  <div class="photo-card-content">
    <strong class="filename">{photo.original_filename}</strong>
    <small
      >{cover ? 'Cover · ' : ''}{photo.rights_status === 'approved'
        ? 'Approved for website'
        : 'Private photo'}</small
    >
    {#if photo.rights_status === 'approved' && !photo.alt_text.trim()}
      <small>Alt text missing</small>
    {/if}
    <button
      class="secondary"
      type="button"
      disabled={busy}
      onclick={() => {
        editing = true;
        onediting(true);
      }}>Edit photo</button
    >
    {#if photo.web_edit_id || photo.instagram_edit_id}<small
        >{photo.web_edit_id ? 'Website: edited' : 'Website: original'} · {photo.instagram_edit_id
          ? 'Instagram: edited'
          : 'Instagram: original'}</small
      >{/if}
    {#if !capture || open}
      <div class="photo-actions">
        <button
          class="secondary"
          type="button"
          disabled={busy}
          aria-expanded={open}
          onclick={toggle}>{open ? 'Close' : 'Photo details'}</button
        >
        <button
          class="secondary"
          type="button"
          disabled={busy || cover}
          onclick={() => onedit('cover')}>{cover ? 'Cover set' : 'Set cover'}</button
        >
        <button
          class="secondary icon"
          type="button"
          title="Move earlier"
          aria-label={'Move ' + photo.original_filename + ' earlier'}
          disabled={busy || first}
          onclick={() => onedit('earlier')}>↑</button
        >
        <button
          class="secondary icon"
          type="button"
          title="Move later"
          aria-label={'Move ' + photo.original_filename + ' later'}
          disabled={busy || last}
          onclick={() => onedit('later')}>↓</button
        >
      </div>
    {:else}
      <button
        class="text-button"
        type="button"
        disabled={busy}
        aria-expanded={open}
        onclick={toggle}>Photo details</button
      >
    {/if}
  </div>
  {#if open}
    <form class="photo-detail" onsubmit={save}>
      <label
        >Alt text <input
          maxlength="500"
          bind:value={alt}
          placeholder="Describe what the photo shows"
        /></label
      >
      {#if approved && !alt.trim()}
        <p class="hint">Add a short description for people who use screen readers.</p>
      {/if}
      <label
        >Photo credit <input
          maxlength="300"
          bind:value={credit}
          placeholder="Photographer or licence, if applicable"
        /></label
      >
      <label class="check"
        ><input type="checkbox" bind:checked={approved} /> I have permission to show this photo on the
        website</label
      >
      <div class="button-row">
        <button disabled={busy}>Save photo details</button>
        <a class="button secondary" href={path + '?size=web'} download={photo.id + '.jpg'}
          >Download JPEG</a
        >
        <button
          class="danger secondary"
          type="button"
          disabled={busy}
          onclick={() => {
            if (confirm('Remove this photo from the statue?')) void onedit('delete');
          }}>Remove photo</button
        >
      </div>
    </form>
  {/if}
  {#if editing}<PhotoEditor
      {path}
      name={photo.original_filename}
      onsaved={onrendered}
      {onsaving}
      onclose={() => {
        editing = false;
        onediting(false);
      }}
    />{/if}
</li>
