import { writable } from 'svelte/store';
import type { ThemeId } from '../lib/monaco-theme';
import { locale as localeStore, applyLocaleAttributes, isLocale, type Locale } from '../lib/i18n';

import {type AppSettings,settingsDefaults} from '../lib/settings-schema';
import {readOwned,applyOwned} from '../lib/settings-extra';
import {clearHfToken,loadHfToken} from '../lib/hf-hub';
export {settingsDefaults,type AppSettings};
export const saveWarning=writable('');
const KEY='dataprep:appSettings', VAULT='cf-provider-keys';
const secret=['openaiApiKey','anthropicApiKey'] as const;
// Keep <html> data attributes in sync so pure CSS can react to the
// accessibility settings (no JS needed at style time). Runs on every
// settings change; cheap string sets.
export function applyA11yAttributes(s: Pick<AppSettings, 'a11yFontScale' | 'a11yHighContrast' | 'a11yReduceMotion'>) {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  el.setAttribute('data-a11y-font', s.a11yFontScale);
  if (s.a11yHighContrast) el.setAttribute('data-a11y-contrast', 'high');
  else el.removeAttribute('data-a11y-contrast');
  if (s.a11yReduceMotion) el.setAttribute('data-a11y-motion', 'reduce');
  else el.removeAttribute('data-a11y-motion');
}


function loadSettings(): AppSettings {
  if(typeof window==='undefined')return {...settingsDefaults};
  try {
    const raw=JSON.parse(localStorage.getItem(KEY)||'{}');
    const keys=JSON.parse(localStorage.getItem(VAULT)||'{}');
    const result:AppSettings & Record<string,any>={...settingsDefaults};
    for (const k of Object.keys(settingsDefaults)) {
      if (Object.hasOwn(raw,k)) result[k]=raw[k];
    }
    // A preference reset may leave deliberately saved credentials in the separate vault.
    const remembered = raw.rememberProviderKeys === true ||
      (raw.rememberProviderKeys === undefined && secret.some(k=>typeof keys?.[k]==='string' && keys[k]));
    const legacy = raw.rememberProviderKeys !== false && secret.some(k=>typeof raw[k]==='string' && raw[k]);
    result.rememberProviderKeys = remembered || legacy;
    for (const k of secret) {
      result[k] = remembered && typeof keys?.[k]==='string' ? keys[k] :
        legacy && typeof raw[k]==='string' ? raw[k] : '';
    }
    const owned=readOwned();
    for(const k in owned)if(!k.startsWith('note')||!(k in raw))result[k]=owned[k];
    for(const k of Object.keys(settingsDefaults) as (keyof AppSettings)[]){
      if(result[k]==null||typeof result[k]!==typeof settingsDefaults[k]||Array.isArray(result[k]))result[k]=settingsDefaults[k];
    }
    if (result.startup === 'chunk' || result.startup === 'editor') result.startup = 'convert';
    if (result.startup === 'video') result.startup = 'tools';
    return result;
  } catch {saveWarning.set('Preferences unavailable. Changes may only last this session.');return {...settingsDefaults}}
}
// Moves any Hugging Face token an older build left in localStorage to this tab session only.
if(typeof window!=='undefined')loadHfToken();
let previous=loadSettings(), receiving=false;
export const appSettings=writable<AppSettings>(previous);
function sync(s:AppSettings){
  applyA11yAttributes(s);
  const loc=isLocale(s.locale)?s.locale:'en-GB';
  localeStore.set(loc);applyLocaleAttributes(loc);
  if(typeof document==='undefined')return;
  document.documentElement.dataset.density=s.density;
  document.documentElement.dataset.accent=s.accent;
  document.documentElement.dataset.font=String(s.font||'plex');
}
appSettings.subscribe(s=>{
  sync(s);
  const last=previous;previous=s;
  if(receiving||typeof window==='undefined')return;
  try{
    const {openaiApiKey,anthropicApiKey,...safe}=s;
    const old=JSON.parse(localStorage.getItem(KEY)||'{}');
    const next:Record<string,unknown>={};
    for(const k of Object.keys(safe) as (keyof typeof safe)[]){
      if(!Object.hasOwn(settingsDefaults,k))continue;
      const changed=last[k]!==s[k];
      next[k]=changed||!Object.hasOwn(old,k)?s[k]:old[k];
      if(changed)applyOwned(k,s[k]);
    }
    if(s.rememberProviderKeys&&(openaiApiKey||anthropicApiKey)){
      if(s===last||!last.rememberProviderKeys||secret.some(k=>s[k]!==last[k]))localStorage.setItem(VAULT,JSON.stringify({openaiApiKey,anthropicApiKey}));
    }else localStorage.removeItem(VAULT);
    localStorage.setItem(KEY,JSON.stringify(next));
    saveWarning.set('');
  }catch{saveWarning.set('Could not save all preferences. Check your browser storage before closing.')}
});
if(typeof window!=='undefined')window.addEventListener('storage',e=>{
  if(![KEY,VAULT,'cf-sheet-autosave','cf-writer-preferences-v1','dataprep:region','photocraft.preferences'].includes(e.key??''))return;
  const next=loadSettings();
  if(!previous.rememberProviderKeys&&!next.rememberProviderKeys)for(const k of secret)next[k]=previous[k];
  receiving=true;
  try{appSettings.set(next)}finally{receiving=false}
});
export function refreshOwned(){
  try{
    const owned=readOwned();
    for(const k of Object.keys(owned))if(k.startsWith('note'))delete owned[k];
    receiving=true;appSettings.update(s=>({...s,...owned}));
  }finally{receiving=false}
}
export function forgetKeys(){
  clearHfHubToken();appSettings.update(s=>({...s,openaiApiKey:'',anthropicApiKey:'',rememberProviderKeys:false}));
  window.dispatchEvent(new Event('cf-forget-credentials'));
}
export function setSyntaxTheme(theme: ThemeId) {
  appSettings.update((s) => ({ ...s, syntaxTheme: theme }));
}

export function updateAppSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  appSettings.update((s) => ({ ...s, [key]: value }));
}

export function clearHfHubToken() {
  clearHfToken();
}
