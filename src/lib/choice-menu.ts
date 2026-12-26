import '../styles/controls.css';

export type Choice = { value: string; label: string; disabled?: boolean; swatch?: string };
let dismiss: (() => void) | undefined;

export function showChoices(trigger: HTMLElement, items: readonly Choice[], value: string, change: (value:string) => void) {
  dismiss?.();
  if (!items.length) return;
  const menu = document.createElement('div');
  menu.className = 'cf-choices';
  menu.setAttribute('role','listbox');
  menu.setAttribute('aria-label',trigger.getAttribute('aria-label') || trigger.title || trigger.innerText);
  const rect = trigger.getBoundingClientRect();
  const below = innerHeight - rect.bottom;
  const above = below < Math.min(300, items.length * 42) && rect.top > below;
  const width = Math.min(innerWidth - 16, Math.max(rect.width, 140));
  const left = getComputedStyle(trigger).direction === 'rtl' ? rect.right-width : rect.left;
  Object.assign(menu.style, {
    width: width+'px', left: Math.max(8, Math.min(left,innerWidth-width-8))+'px',
    maxHeight: Math.min(320,Math.max(0,(above ? rect.top : below)-12))+'px',
    top: above ? 'auto' : rect.bottom+4+'px', bottom: above ? innerHeight-rect.top+4+'px' : 'auto'
  });
  const controller = new AbortController();
  const {signal} = controller;
  function close() {
    controller.abort();
    menu.remove();
    trigger.setAttribute('aria-expanded','false');
    dismiss = undefined;
  }
  dismiss = close;
  const buttons = items.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute('role','option');
    button.setAttribute('aria-selected',String(item.value === value));
    button.disabled = !!item.disabled;
    if (item.swatch) {
      const dot = document.createElement('i');
      dot.className = 'accent-dot';
      dot.dataset.swatch = item.swatch;
      button.append(dot);
    }
    button.append(item.label);
    button.onclick = () => {
      close();
      trigger.focus({preventScroll:true});
      if (item.value !== value) change(item.value);
    };
    menu.append(button);
    return button;
  }).filter(button => !button.disabled);
  if (!buttons.length) { close(); return; }
  const host = trigger.closest('dialog[open]') ?? document.body;
  host.append(menu);
  trigger.setAttribute('aria-expanded','true');
  function focus(button: HTMLButtonElement) {
    button.focus({preventScroll:true});
    menu.scrollTop = button.offsetTop - (menu.clientHeight-button.offsetHeight)/2;
  }
  focus(buttons.find(b=>b.getAttribute('aria-selected')==='true') ?? buttons[0]);
  let prefix = '', last = 0;
  menu.onkeydown = event => {
    event.stopPropagation();
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next:Record<string,number> = {ArrowDown:i+1,ArrowUp:i-1,Home:0,End:buttons.length-1};
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      close();
      trigger.focus({preventScroll:true});
    } else if (Object.hasOwn(next,event.key)) {
      event.preventDefault();
      focus(buttons[(next[event.key]+buttons.length)%buttons.length]);
    } else if (event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey) {
      prefix = (event.timeStamp-last < 700 ? prefix : '') + event.key.toLocaleLowerCase();
      last = event.timeStamp;
      const match = buttons.find(b => b.textContent?.toLocaleLowerCase().startsWith(prefix));
      if (match) focus(match);
    }
  };
  const outside = (event:Event) => { if (!menu.contains(event.target as Node)) close(); };
  document.addEventListener('pointerdown',outside,{capture:true,signal});
  document.addEventListener('focusin',outside,{capture:true,signal});
  document.addEventListener('scroll',outside,{capture:true,signal});
  window.addEventListener('resize',close,{signal});
  host.addEventListener('close',close,{signal});
}

// Retain form values, labels and framework bindings for existing tool controls.
function openSelect(select:HTMLSelectElement) {
  select.focus({preventScroll:true});
  showChoices(select,Array.from(select.options).map(option => ({
    value:String(option.index), label:option.label, disabled:option.matches(':disabled')
  })).filter((_,index)=>!select.options[index].hidden),String(select.selectedIndex), index => {
    select.selectedIndex=Number(index);
    select.dispatchEvent(new Event('input',{bubbles:true}));
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
}
if (typeof document !== 'undefined') {
  const picker = (target:EventTarget|null) => target instanceof HTMLSelectElement && !target.multiple && target.size <= 1 && !target.matches(':disabled');
  document.addEventListener('mousedown', event => {
    if (event.button === 0 && picker(event.target)) event.preventDefault();
  },true);
  document.addEventListener('click', event => {
    if (!picker(event.target)) return;
    event.preventDefault();
    openSelect(event.target as HTMLSelectElement);
  },true);
  document.addEventListener('keydown', event => {
    if (!picker(event.target) || !['Enter',' ','ArrowDown','ArrowUp','F4'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    openSelect(event.target as HTMLSelectElement);
  },true);
}
