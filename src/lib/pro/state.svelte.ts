// The Professional mode switch and its options, shared by Settings, the tool screens and custom views.
import { PRO_DEFAULTS, type ProSettings } from './format';
export const pro = $state<ProSettings>({ ...PRO_DEFAULTS });
