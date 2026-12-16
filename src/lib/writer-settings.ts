import { PAPER_NAMES } from './writer-paper';
import { defaults, type Preferences } from './writer-preferences';
import {
  createElement,
  SlidersHorizontal,
  Monitor,
  SpellCheck,
  Save,
  Languages,
  Accessibility,
  Settings2,
  Search,
} from 'lucide';

type Option = [keyof Preferences, string, string[]?];
type Group = [string, ...Option[]];
type Category = [string, typeof Monitor, ...Group[]];
const languages = [
  'Automatic',
  'en-AU',
  'en-US',
  'en-GB',
  'en-CA',
  'en-IN',
  'es-ES',
  'es-MX',
  'pt-BR',
  'fr-FR',
  'de-DE',
  'it-IT',
  'pl-PL',
  'ru-RU',
  'ja-JP',
  'zh-CN',
  'ko-KR',
  'ml-IN',
  'hi-IN',
  'ar-SA',
];
const categories: Category[] = [
  [
    'General',
    SlidersHorizontal,
    [
      'Interface',
      ['theme', 'Interface theme', ['Follow convertFlow', 'Light', 'Dark']],
      ['scale', 'Interface size', ['90%', '100%', '110%', '125%', '150%']],
      ['paper', 'Screen paper color', ['Document color', 'White', 'Ivory', 'Pale green', 'Blue grey']],
      ['darkPage', 'Dark page with light text'],
    ],
    ['Start-up', ['start', 'Show the Start screen when Writer starts']],
    ['Personalize', ['name', 'User name for new tracked changes']],
  ],
  [
    'Display',
    Monitor,
    ['Formatting marks', ['marks', 'Show paragraph marks']],
    [
      'Page display',
      ['ruler', 'Show horizontal ruler'],
      ['vertical', 'Show vertical ruler'],
      ['grid', 'Show gridlines'],
      ['numerals', 'Numerals for page numbers', ['Western', 'Arabic-Indic', 'Eastern Arabic-Indic', 'Devanagari']],
    ],
    ['Status bar', ['stats', 'Show counts', ['Words and characters', 'Words', 'Characters', 'None']]],
    ['Printing', ['backgrounds', 'Print background colors']],
  ],
  [
    'Proofing',
    SpellCheck,
    ['Spelling', ['spelling', 'Check spelling as you type']],
    [
      'AutoCorrect',
      ['autocorrect', 'Replace two hyphens with an em dash'],
      ['capitalize', 'Capitalize the first letter of a paragraph'],
    ],
  ],
  [
    'Save',
    Save,
    [
      'Save documents',
      ['autosave', 'AutoSave drafts on this device'],
      ['delay', 'Save after typing stops', ['0.5 seconds', '1 second', '3 seconds', '5 seconds', '10 seconds']],
    ],
    ['Privacy', ['privateExport', 'Remove tracked change author names in Word copies']],
  ],
  [
    'Language',
    Languages,
    ['Proofing language', ['language', 'Spelling and read aloud language', languages]],
    ['Regional formats', ['region', 'Dates and times', languages]],
  ],
  [
    'Accessibility',
    Accessibility,
    ['Visual effects', ['motion', 'Animations', ['System', 'Reduced', 'Full']]],
    [
      'Read Aloud',
      ['speed', 'Reading speed', ['0.5×', '0.75×', '1×', '1.25×', '1.5×', '1.75×', '2×']],
      ['skipCitations', 'Skip numbered citations'],
    ],
  ],
  [
    'Advanced',
    Settings2,
    ['Editing', ['replace', 'Typing replaces selected text']],
    [
      'Display',
      ['units', 'Measurement units', ['Centimeters', 'Inches']],
      ['recent', 'Number of recent documents', ['0', '5', '10', '20', '30', '50', '100', 'All']],
      ['zoom', 'Default zoom', ['75%', '90%', '100%', '110%', '125%', '150%', '200%']],
    ],
    [
      'New documents',
      ['defaultPaper', 'Paper size', PAPER_NAMES],
      ['defaultView', 'Default view', ['Pages', 'Pageless']],
    ],
  ],
];
const notes: Record<string, string> = {
  General: 'Screen paper colors affect the editor only. Printed and downloaded documents keep their original colors.',
  Display: 'Rulers are available in Pages view.',
  Proofing: 'Spelling suggestions depend on the dictionaries installed in your browser.',
  Save: 'Drafts stay in this browser. Download a copy to keep it outside this device.',
  Language: 'Writer uses the languages available on your device. The interface is in English.',
  Accessibility: 'Read Aloud uses voices provided by your browser or operating system.',
  Advanced: 'Paper size and view apply to new documents. Use Layout to change an existing document.',
};
export function settingsPanel(
  box: HTMLElement,
  current: Preferences,
  apply: (prefs: Preferences) => boolean,
  initial = 'General',
) {
  const dialog = box.closest('dialog')!;
  const draft = { ...current };
  box.className = 'writer-options';
  const side = document.createElement('div'),
    main = document.createElement('div'),
    actions = document.createElement('div');
  side.className = 'option-tabs';
  main.className = 'option-main';
  actions.className = 'option-actions';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search options';
  search.setAttribute('aria-label', 'Search options');
  const finder = document.createElement('div');
  finder.append(createElement(Search), search);
  side.append(finder);
  const tabs: HTMLButtonElement[] = [];
  let active = Math.max(
    0,
    categories.findIndex(([name]) => name === initial),
  );
  function button(parent: HTMLElement, name: string, click: () => void) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = click;
    parent.append(b);
    return b;
  }
  function show() {
    const query = search.value.trim().toLowerCase();
    main.replaceChildren();
    main.scrollTop = 0;
    categories.forEach(([name, , ...groups], i) => {
      tabs[i].setAttribute('aria-current', String(!query && active === i));
      if (!query && active !== i) return;
      const panel = document.createElement('section');
      for (const [group, ...fields] of groups) {
        const rows = fields.filter(([, label]) => [name, group, label].join(' ').toLowerCase().includes(query));
        if (!rows.length) continue;
        const heading = document.createElement('h4');
        heading.textContent = group;
        panel.append(heading);
        for (const [key, label, values] of rows) {
          const row = document.createElement('label');
          const input = values ? document.createElement('select') : document.createElement('input');
          input.setAttribute('aria-label', label);
          input.name = key;
          if (input instanceof HTMLSelectElement) {
            for (const value of values!) {
              let text = value;
              if (values === languages && value !== 'Automatic') {
                try {
                  text =
                    new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' }).of(value) || value;
                } catch {}
              }
              input.add(new Option(text, value));
            }
            input.value = String(draft[key]);
          } else if (typeof draft[key] === 'boolean') {
            input.type = 'checkbox';
            input.checked = Boolean(draft[key]);
          } else {
            input.value = String(draft[key]);
            input.maxLength = 60;
          }
          input.oninput = () =>
            Object.assign(draft, {
              [key]: input instanceof HTMLInputElement && input.type === 'checkbox' ? input.checked : input.value,
            });
          if (input.type === 'checkbox') row.append(input, label);
          else row.append(label, input);
          panel.append(row);
        }
      }
      if (panel.childElementCount) {
        const title = document.createElement('h3');
        title.textContent = name;
        panel.prepend(title);
        if (!query) panel.append(Object.assign(document.createElement('p'), { textContent: notes[name] }));
        main.append(panel);
      }
    });
    if (!main.childElementCount) main.textContent = 'No matching options.';
  }
  categories.forEach(([name, icon], index) => {
    const b = button(side, name, () => {
      active = index;
      search.value = '';
      show();
    });
    b.prepend(createElement(icon));
    tabs.push(b);
  });
  search.oninput = show;
  const notice = document.createElement('span');
  notice.role = 'status';
  button(actions, 'Reset category', () => {
    for (const [, ...rows] of categories[active].slice(2) as Group[])
      for (const [key] of rows) Object.assign(draft, { [key]: defaults[key] });
    search.value = '';
    show();
  });
  actions.append(notice);
  button(actions, 'Cancel', () => dialog.close());
  function save() {
    draft.name = draft.name.trim() || defaults.name;
    const ok = apply({ ...draft });
    notice.textContent = ok ? 'Saved' : 'Browser storage unavailable';
    return ok;
  }
  button(actions, 'Apply', save);
  button(actions, 'OK', () => {
    if (save()) dialog.close();
  });
  box.append(side, main, actions);
  show();
  search.focus();
}
