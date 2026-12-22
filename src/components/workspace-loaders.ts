export const loaders={
    convert:()=>import('./ConvertTab.svelte'),chunk:()=>import('./ChunkTab.svelte'),
    editor:()=>import('./EditorTab.svelte'),tools:()=>import('./ToolkitTab.svelte'),
    sheet:()=>import('./SheetEditorTab.svelte'),
    word:()=>import('./WordEditorTab.svelte'),photo:()=>import('./PhotoEditorTab.svelte'),
    notepad:()=>import('./NotepadTab.svelte'),accounts:()=>import('./AccountsTab.svelte'),palette:()=>import('./CommandPalette.svelte')
  };

// Prefetch code only after deliberate hover or keyboard focus. The component
// still mounts on selection, so this cannot start workers or helper polling.
export function warmWorkspace(button: HTMLElement) {
  let timer: ReturnType<typeof setTimeout>;
  function cancel() { clearTimeout(timer); }
  function schedule() {
    cancel();
    const connection = (navigator as Navigator & {connection?: {saveData?:boolean; effectiveType?:string}}).connection;
    if (connection?.saveData || connection?.effectiveType?.includes('2g')) return;
    timer = setTimeout(() => {
      const key = button.getAttribute('aria-controls')?.replace(/^panel-/, '');
      if (key && Object.hasOwn(loaders, key) && button.getAttribute('aria-selected') !== 'true') {
        void loaders[key as keyof typeof loaders]().catch(() => {});
      }
    }, 100);
  }
  const events = new AbortController();
  const options = {signal:events.signal};
  button.addEventListener('pointerenter',schedule,options);
  button.addEventListener('focus',schedule,options);
  button.addEventListener('pointerleave',cancel,options);
  button.addEventListener('blur',cancel,options);
  return {destroy(){cancel(); events.abort();}};
}
