import { translate } from './i18n';
import '../styles/controls.css';

function ask(key:string, initial?:string, values:Record<string,string|number> = {}):Promise<string|null> {
  const message = translate(key).replace(/\{(\w+)\}/g, (token, name:string) =>
    Object.hasOwn(values,name) ? String(values[name]) : token);
  const dialog = document.createElement('dialog');
  dialog.className = 'cf-dialog';
  dialog.setAttribute('aria-label',message);
  const description = document.createElement('p');
  description.textContent = message;
  dialog.append(description);
  const field = document.createElement('input');
  if (initial !== undefined) {
    field.value = initial;
    field.setAttribute('aria-label',message);
    dialog.append(field);
  }
  const actions = document.createElement('div');
  actions.className = 'cf-actions';
  const cancel = document.createElement('button');
  const accept = document.createElement('button');
  cancel.textContent = translate('cv.cancelBtn');
  accept.textContent = translate('cv.continue');
  actions.append(cancel,accept);
  dialog.append(actions);
  cancel.onclick = () => dialog.close();
  accept.onclick = () => dialog.close('accept');
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.target === field && event.key === 'Enter' && !event.isComposing) dialog.close('accept');
  };
  return new Promise(resolve=>{
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'accept' ? field.value : null);
    };
    document.body.append(dialog);
    dialog.showModal();
    if (initial !== undefined) { field.focus(); field.select(); }
    else cancel.focus();
  });
}
export const appConfirm = async (key:string, values?:Record<string,string|number>) => (await ask(key,undefined,values)) !== null;
export const appPrompt = (message:string, initial='') => ask(message,initial);
