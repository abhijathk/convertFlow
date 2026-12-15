type Macro = { name: string; steps: string[] };
type Personal = { hidden: string[]; slots: string[]; macros: Macro[] };
const storageKey = 'convertflow.writer.personal.v1';
// Only replay editing actions from this list. Do not run document scripts, clicks,
// file actions, clipboard access or arbitrary commands from storage.
const allowed = new Set(
  [
    'Bold',
    'Italic',
    'Underline',
    'Strikethrough',
    'Superscript',
    'Subscript',
    'Highlight',
    'Clear formatting',
    'Align left',
    'Align center',
    'Align right',
    'Align justify',
    'Bullet list',
    'Numbered list',
    'Increase indent',
    'Decrease indent',
    'Increase font size',
    'Decrease font size',
    'Normal',
    ...Array.from({ length: 6 }, (_, i) => 'Heading ' + (i + 1)),
  ].map((name) => 'Home / ' + name),
);
function read(): Personal {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (Array.isArray(data?.hidden) && Array.isArray(data?.slots) && Array.isArray(data?.macros)) {
      return {
        ...data,
        macros: data.macros.filter(
          (m: Macro) =>
            typeof m?.name === 'string' &&
            Array.isArray(m.steps) &&
            m.steps.length <= 64 &&
            m.steps.every((k) => allowed.has(k)),
        ),
      };
    }
  } catch {}
  return { hidden: [], slots: [], macros: [] };
}
export function personalize(
  tabs: Map<string, HTMLElement>,
  actions: Map<string, () => unknown>,
  modal: (name: string) => HTMLElement,
  close: () => void,
) {
  const settings = read();
  const buttons = new Map<string, HTMLButtonElement>();
  const recorder = document.createElement('button');
  recorder.id = 'recording';
  recorder.hidden = true;
  document.querySelector('.top')!.append(recorder);
  let recording: string[] | null = null;
  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
      return true;
    } catch {
      modal('Settings').textContent = 'Changes apply until you reload. Browser storage is unavailable.';
      return false;
    }
  }
  function button(parent: HTMLElement, label: string, run: () => void) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = run;
    parent.append(b);
    return b;
  }
  function apply() {
    for (const [id, b] of buttons) b.hidden = settings.hidden.includes(id);
    for (const panel of tabs.values())
      for (const g of panel.querySelectorAll<HTMLElement>('.group')) {
        g.hidden = !g.querySelector('button:not([hidden]),input,select');
      }
  }
  function initialize() {
    for (const [tabName, panel] of tabs) {
      for (const b of panel.querySelectorAll<HTMLButtonElement>('button[aria-label]')) {
        const key = tabName + ' / ' + b.getAttribute('aria-label');
        if (!actions.has(key) || key === 'View / Customize ribbon') continue;
        buttons.set(key, b);
        if (allowed.has(key))
          b.addEventListener('click', () => {
            if (!recording || recording.length >= 64) return;
            recording.push(key);
            recorder.textContent = 'Stop recording · ' + recording.length;
          });
      }
    }
    apply();
  }
  function ribbon() {
    const box = modal('Customize ribbon');
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Ribbon tab');
    for (const name of tabs.keys()) select.add(new Option(name, name));
    const list = document.createElement('div');
    list.className = 'custom-tools';
    const hidden = new Set(settings.hidden);
    box.append(select, list);
    function render() {
      list.replaceChildren();
      for (const key of buttons.keys()) {
        if (!key.startsWith(select.value + ' / ')) continue;
        const label = document.createElement('label'),
          toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = !hidden.has(key);
        toggle.onchange = () => {
          if (toggle.checked) hidden.delete(key);
          else hidden.add(key);
        };
        label.append(toggle, key.slice(select.value.length + 3));
        list.append(label);
      }
    }
    select.onchange = render;
    render();
    button(box, 'Restore all tools', () => {
      hidden.clear();
      render();
    });
    button(box, 'Apply', () => {
      settings.hidden = [...hidden];
      apply();
      if (persist()) close();
    });
  }
  function keyboard() {
    const box = modal('Customize keyboard');
    const slots = Array.from({ length: 9 }, (_, i) => {
      const label = document.createElement('label'),
        select = document.createElement('select');
      select.add(new Option('Unassigned', ''));
      for (const id of actions.keys()) if (!id.startsWith('File / ')) select.add(new Option(id, id));
      select.value = settings.slots[i] || '';
      label.append('Ctrl / ⌘ + Alt + ' + (i + 1), select);
      box.append(label);
      return select;
    });
    button(box, 'Clear bindings', () => slots.forEach((s) => (s.value = '')));
    button(box, 'Apply', () => {
      settings.slots = slots.map((s) => s.value);
      if (persist()) close();
    });
  }
  function runKey(e: KeyboardEvent) {
    if (!e.altKey || (!e.ctrlKey && !e.metaKey) || e.getModifierState('AltGraph') || !/^Digit[1-9]$/.test(e.code))
      return false;
    const run = actions.get(settings.slots[Number(e.code.slice(-1)) - 1]);
    if (!run) return false;
    e.preventDefault();
    run();
    return true;
  }
  function record() {
    if (recording) {
      const steps = recording;
      recording = null;
      recorder.hidden = true;
      const box = modal('Save formatting macro');
      if (!steps.length) {
        box.textContent = 'No formatting buttons were recorded.';
        return;
      }
      const input = document.createElement('input');
      input.placeholder = 'Macro name';
      input.maxLength = 60;
      box.append(input, steps.map((k) => k.slice(7)).join(' → '));
      button(box, 'Save macro', () => {
        const name = input.value.trim();
        if (!name) return;
        settings.macros.push({ name, steps });
        if (persist()) close();
      });
      input.focus();
      return;
    }
    const box = modal('Record formatting macro');
    box.append(
      'Use these Home ribbon buttons, then choose Stop recording. Up to 64 actions are saved locally. Typing and file operations stay out of the recording.',
    );
    const p = document.createElement('p');
    p.textContent = [...allowed]
      .filter((key) => buttons.has(key))
      .map((key) => key.slice(7))
      .join(' · ');
    box.append(p);
    button(box, 'Start recording', () => {
      close();
      recording = [];
      recorder.textContent = 'Stop recording · 0';
      recorder.hidden = false;
      document.querySelector<HTMLButtonElement>('nav [title="Home"]')?.click();
    });
  }
  recorder.onclick = record;
  function library() {
    if (recording) return record();
    const box = modal('Formatting macros');
    button(box, 'Record macro', record);
    settings.macros.forEach(({ name, steps }, i) => {
      const row = document.createElement('div');
      row.className = 'template-entry';
      box.append(row);
      const run = button(row, 'Run ' + name, () => {
        close();
        for (const key of steps) if (allowed.has(key)) actions.get(key)?.();
      });
      run.title = steps.map((k) => k.slice(7)).join(' → ');
      button(row, 'Delete', () => {
        settings.macros.splice(i, 1);
        if (persist()) library();
      });
    });
  }
  return { initialize, keyboard, ribbon, record, library, runKey };
}
