<script lang="ts">
  import { onMount } from 'svelte';
  import type { Photo } from '$lib/model';
  import { defaultAdjustments, type PhotoAdjustments } from '$lib/photo-adjustments';
  import { photoFrame } from '$lib/photo-pixels';
  import { message, RequestError, send } from '$lib/client';
  let {
    path,
    name,
    onsaved,
    onclose,
    onsaving,
  }: {
    path: string;
    name: string;
    onsaved: (photos: Photo[]) => void;
    onclose: () => void;
    onsaving: (saving: boolean) => void;
  } = $props();
  const fresh = () => structuredClone(defaultAdjustments);
  let settings = $state<PhotoAdjustments>(fresh());
  let photo = $state<Photo>();
  let destination = $state<'website' | 'instagram' | 'both'>('website');
  let mode = $state('edited');
  let loaded = $state(false),
    loading = $state(true),
    saving = $state(false),
    previewBusy = $state(false),
    before = $state(false);
  let error = $state(''),
    savedState = $state('');
  let previewFailed = $state(false);
  let dialog: HTMLDialogElement,
    originalCanvas: HTMLCanvasElement,
    previewCanvas: HTMLCanvasElement;
  let width = 1,
    height = 1;
  let worker: Worker,
    workerBusy = false,
    queued: PhotoAdjustments | undefined;
  let timer: ReturnType<typeof setTimeout>;
  const controls = [
    { key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 1 },
    { key: 'gamma', label: 'Gamma', min: 0.25, max: 3, step: 0.05 },
    { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1 },
    { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1 },
    { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1 },
    { key: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1 },
    { key: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1 },
    { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, step: 1 },
  ] as const;
  const serialized = $derived(JSON.stringify({ settings, mode, destination }));
  const dirty = $derived(loaded && serialized !== savedState);
  function close() {
    if (saving) return;
    if (dirty && !confirm('Discard the unsaved photo adjustments?')) return;
    dialog.close();
    onclose();
  }
  function loadVersion(target: 'website' | 'instagram') {
    const version = target === 'website' ? photo?.web_edit : photo?.instagram_edit;
    settings = version ? JSON.parse(JSON.stringify(version.settings)) : fresh();
    mode = 'edited';
  }
  function changeDestination(event: Event) {
    const target = (event.currentTarget as HTMLSelectElement).value as typeof destination;
    if (
      dirty &&
      !confirm('Load the saved version for this destination and discard these unsaved adjustments?')
    ) {
      (event.currentTarget as HTMLSelectElement).value = destination;
      return;
    }
    destination = target;
    loadVersion(target === 'instagram' ? 'instagram' : 'website');
    savedState = JSON.stringify({ settings, mode, destination });
  }
  function dispatch() {
    if (workerBusy || !queued) return;
    const next = queued;
    queued = undefined;
    workerBusy = true;
    previewBusy = true;
    worker.postMessage({ settings: next });
  }
  $effect(() => {
    const next =
      mode === 'original' ? fresh() : (JSON.parse(JSON.stringify(settings)) as PhotoAdjustments);
    if (!loaded) return;
    queued = next;
    previewBusy = true;
    clearTimeout(timer);
    timer = setTimeout(dispatch, 35);
    return () => clearTimeout(timer);
  });
  onMount(() => {
    dialog.showModal();
    const controller = new AbortController();
    let objectUrl = '';
    worker = new Worker(new URL('../photo-editor.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      workerBusy = false;
      if (event.data.error) {
        error = event.data.error;
        previewFailed = true;
      } else {
        previewFailed = false;
        previewCanvas.width = event.data.width;
        previewCanvas.height = event.data.height;
        previewCanvas
          .getContext('2d')!
          .putImageData(new ImageData(event.data.data, event.data.width, event.data.height), 0, 0);
      }
      previewBusy = Boolean(queued);
      if (queued) dispatch();
    };
    worker.onerror = () => {
      workerBusy = false;
      previewBusy = false;
      previewFailed = true;
      error = 'The photo preview could not load. Close the editor and try again.';
    };
    async function load() {
      try {
        const response = await fetch(path + '/render', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok)
          throw new RequestError(
            response.status,
            'Could not load the saved photo versions. Close and reopen the editor.',
          );
        photo = await response.json();
        loadVersion('website');
        const source = await fetch(path + '?size=web&target=original', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!source.ok) throw new RequestError(source.status, 'Could not load the original photo.');
        objectUrl = URL.createObjectURL(await source.blob());
        const image = new Image();
        image.src = objectUrl;
        await image.decode();
        if (controller.signal.aborted) return;
        const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
        width = Math.max(1, Math.round(image.naturalWidth * scale));
        height = Math.max(1, Math.round(image.naturalHeight * scale));
        originalCanvas.width = width;
        originalCanvas.height = height;
        const context = originalCanvas.getContext('2d', { willReadFrequently: true })!;
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height);
        worker.postMessage({ source: { data: pixels.data, width, height } }, [pixels.data.buffer]);
        savedState = JSON.stringify({ settings, mode, destination });
        loaded = true;
      } catch (cause) {
        if (!controller.signal.aborted) error = message(cause);
      } finally {
        if (!controller.signal.aborted) loading = false;
      }
    }
    void load();
    const release = () => (before = false);
    window.addEventListener('blur', release);
    return () => {
      controller.abort();
      worker.terminate();
      clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      window.removeEventListener('blur', release);
    };
  });
  async function save() {
    if (!photo || saving || previewBusy) return;
    saving = true;
    onsaving(true);
    error = '';
    try {
      const result = await send<{ photos: Photo[] }>(path + '/render', 'POST', {
        revision: photo.edit_revision,
        destination,
        settings: mode === 'original' ? null : settings,
      });
      onsaved(result.photos);
      dialog.close();
      onclose();
    } catch (cause) {
      error = message(cause);
    } finally {
      saving = false;
      onsaving(false);
    }
  }
  function cropPreset(event: Event) {
    const value = (event.currentTarget as HTMLSelectElement).value;
    if (value === 'custom') return;
    if (value === 'original') {
      settings.crop = { x: 50, y: 50, width: 100, height: 100 };
      return;
    }
    const [a, b] = value.split(':').map(Number),
      frame = photoFrame(width, height, settings);
    const aspect = a / b,
      fullAspect = frame.width / frame.height;
    settings.crop = {
      x: 50,
      y: 50,
      width: fullAspect > aspect ? (100 * aspect) / fullAspect : 100,
      height: fullAspect > aspect ? 100 : (100 * fullAspect) / aspect,
    };
  }
</script>

<dialog
  bind:this={dialog}
  class="photo-editor"
  aria-labelledby="photo-editor-title"
  oncancel={(event) => {
    event.preventDefault();
    close();
  }}
>
  <header>
    <h2 id="photo-editor-title">Edit photo</h2>
    <button class="secondary" type="button" disabled={saving} onclick={close}>Close editor</button>
  </header>
  <p class="filename">{name}</p>
  <div class="editor-layout">
    <div class="preview-side">
      <div
        class="preview"
        role="img"
        aria-label={before ? 'Original photo preview' : 'Edited photo preview'}
        aria-busy={loading || previewBusy}
      >
        <canvas
          bind:this={originalCanvas}
          hidden={!before}
          aria-hidden="true"
          data-testid="photo-original-canvas"
        ></canvas>
        <canvas
          bind:this={previewCanvas}
          hidden={before}
          aria-hidden="true"
          data-testid="photo-edited-canvas"
        ></canvas>
      </div>
      <button
        type="button"
        class="secondary before"
        disabled={!loaded}
        aria-pressed={before}
        onpointerdown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          before = true;
        }}
        onpointerup={() => (before = false)}
        onpointercancel={() => (before = false)}
        onlostpointercapture={() => (before = false)}
        onblur={() => (before = false)}
        onkeydown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            before = true;
          }
        }}
        onkeyup={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            before = false;
          }
        }}
        oncontextmenu={(event) => event.preventDefault()}>Hold Before to compare</button
      >
      {#if loading}<p role="status">Loading photo…</p>{:else if previewBusy}<p role="status">
          Updating preview…
        </p>{/if}
      <p class="hint">
        Preview uses a smaller image for speed. Saved edits keep the original and do not change the
        published website until you publish an update.
      </p>
    </div>
    <div class="adjustments">
      <fieldset disabled={loading || saving || !loaded}>
        <label
          >Save for<select value={destination} onchange={changeDestination}
            ><option value="website">Website</option><option value="instagram">Instagram</option
            ><option value="both">Website and Instagram</option></select
          ></label
        >
        <p class="hint">
          Each destination has its own saved version. Saving for both applies these adjustments to
          both.
        </p>
        <label
          >Version to use<select bind:value={mode}
            ><option value="edited">Edited version</option><option value="original"
              >Original (unedited)</option
            ></select
          ></label
        >
        <div class="button-row">
          <button type="button" class="secondary" onclick={() => loadVersion('website')}
            >Load website settings</button
          ><button type="button" class="secondary" onclick={() => loadVersion('instagram')}
            >Load Instagram settings</button
          >
        </div>
      </fieldset>
      <fieldset disabled={loading || saving || !loaded || mode === 'original'}>
        <legend>Light and colour</legend>
        {#each controls as control}
          <label class="slider" for={'photo-edit-' + control.key}
            >{control.label}<output>{settings[control.key]}</output><input
              id={'photo-edit-' + control.key}
              aria-label={control.label}
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              bind:value={settings[control.key]}
            /></label
          >
        {/each}
        <details>
          <summary>Crop and orientation</summary>
          <div class="button-row">
            <button
              type="button"
              class="secondary"
              onclick={() =>
                (settings.rotation = ((settings.rotation + 270) %
                  360) as PhotoAdjustments['rotation'])}>Rotate left</button
            ><button
              type="button"
              class="secondary"
              onclick={() =>
                (settings.rotation = ((settings.rotation + 90) %
                  360) as PhotoAdjustments['rotation'])}>Rotate right</button
            >
          </div>
          <label class="check"
            ><input type="checkbox" bind:checked={settings.flip_horizontal} /> Flip horizontally</label
          >
          <label class="check"
            ><input type="checkbox" bind:checked={settings.flip_vertical} /> Flip vertically</label
          >
          <label class="slider" for="photo-edit-straighten"
            >Straighten<output>{settings.straighten}°</output><input
              id="photo-edit-straighten"
              aria-label="Straighten"
              type="range"
              min="-15"
              max="15"
              step="0.1"
              bind:value={settings.straighten}
            /></label
          >
          <p class="hint">Straightening trims the edges to avoid empty corners.</p>
          <label
            >Crop preset<select onchange={cropPreset}
              ><option value="custom">Custom</option><option value="original">Full image</option
              ><option value="1:1">Square</option><option value="4:3">4:3 landscape</option><option
                value="3:4">3:4 portrait</option
              ><option value="16:9">16:9 landscape</option><option value="9:16"
                >9:16 portrait</option
              ></select
            ></label
          >
          <label class="slider" for="photo-edit-crop-width"
            >Crop width<output>{Math.round(settings.crop.width)}%</output><input
              id="photo-edit-crop-width"
              aria-label="Crop width"
              type="range"
              min="1"
              max="100"
              step="1"
              bind:value={settings.crop.width}
            /></label
          >
          <label class="slider" for="photo-edit-crop-height"
            >Crop height<output>{Math.round(settings.crop.height)}%</output><input
              id="photo-edit-crop-height"
              aria-label="Crop height"
              type="range"
              min="1"
              max="100"
              step="1"
              bind:value={settings.crop.height}
            /></label
          >
          <label class="slider" for="photo-edit-crop-x"
            >Crop horizontal position<output>{settings.crop.x}%</output><input
              id="photo-edit-crop-x"
              aria-label="Crop horizontal position"
              type="range"
              min="0"
              max="100"
              bind:value={settings.crop.x}
            /></label
          >
          <label class="slider" for="photo-edit-crop-y"
            >Crop vertical position<output>{settings.crop.y}%</output><input
              id="photo-edit-crop-y"
              aria-label="Crop vertical position"
              type="range"
              min="0"
              max="100"
              bind:value={settings.crop.y}
            /></label
          >
        </details>
        <button type="button" class="secondary" onclick={() => (settings = fresh())}
          >Reset adjustments</button
        >
      </fieldset>
    </div>
  </div>
  <footer>
    {#if error}<p role="alert" class="error">{error}</p>{/if}
    <button
      type="button"
      disabled={!loaded || saving || previewBusy || previewFailed}
      onclick={save}
      >{saving
        ? 'Saving edited photo…'
        : destination === 'both'
          ? 'Save for website and Instagram'
          : destination === 'website'
            ? 'Save website version'
            : 'Save Instagram version'}</button
    ><button type="button" class="secondary" disabled={saving} onclick={close}
      >Cancel photo edits</button
    ><a href={path + '?size=original'} download>Download original</a>
  </footer>
</dialog>

<style>
  dialog {
    width: min(1050px, calc(100vw - 1rem));
    max-height: 96svh;
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 1rem;
    background: #faf7ff;
    color: var(--ink, #282035);
  }
  dialog::backdrop {
    background: #20162bb8;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
  }
  h2 {
    margin: 0;
  }
  .filename {
    overflow-wrap: anywhere;
  }
  .editor-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 1rem;
  }
  .preview-side {
    position: sticky;
    top: 0;
    align-self: start;
    background: #faf7ff;
  }
  .preview {
    height: min(45svh, 480px);
    display: grid;
    place-items: center;
    background: #211b29;
    border-radius: 10px;
  }
  canvas {
    display: block;
    max-width: 100%;
    max-height: min(45svh, 480px);
    object-fit: contain;
  }
  canvas[hidden] {
    display: none;
  }
  .before {
    touch-action: none;
    user-select: none;
    margin-top: 0.5rem;
  }
  fieldset {
    min-width: 0;
    border: 0;
    margin: 0 0 1rem;
    padding: 0;
  }
  legend {
    font-weight: 700;
    padding: 0.6rem 0;
  }
  .slider {
    display: grid;
    grid-template-columns: 1fr auto;
  }
  .slider input {
    accent-color: #7138ab;
    grid-column: 1 / -1;
    width: 100%;
    min-height: 44px;
  }
  output {
    font-variant-numeric: tabular-nums;
  }
  details {
    margin: 1rem 0;
  }
  summary {
    min-height: 44px;
    cursor: pointer;
  }
  footer {
    position: sticky;
    bottom: -1rem;
    background: #faf7ff;
    padding: 0.7rem 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    border-top: 1px solid var(--line);
  }
  footer .error {
    flex-basis: 100%;
    margin: 0.2rem 0;
  }
  @media (max-width: 700px) {
    .editor-layout {
      display: block;
    }
    .preview-side {
      z-index: 1;
    }
    .preview {
      height: 30svh;
    }
    canvas {
      max-height: 30svh;
    }
    .preview-side .hint {
      display: none;
    }
    footer {
      z-index: 2;
    }
  }
</style>
