import type { Component } from 'svelte';

/** Interactive tools that don't fit the input → options → output shape. */
export const CUSTOM_VIEWS: Record<string, () => Promise<{ default: Component<any> }>> = {
  stopwatch: () => import('./custom/StopwatchView.svelte'),
  timer: () => import('./custom/TimerView.svelte'),
  pomodoro: () => import('./custom/PomodoroView.svelte'),
  metronome: () => import('./custom/MetronomeView.svelte'),
  recorder: () => import('./custom/VoiceRecorderView.svelte'),
  keyboard: () => import('./custom/KeyboardTesterView.svelte'),
  browserinfo: () => import('./custom/BrowserInfoView.svelte'),
  playground: () => import('./custom/PlaygroundView.svelte'),
  httpclient: () => import('./custom/HttpClientView.svelte'),
  document: () => import('./custom/DocumentView.svelte'),
  pdfstudio: () => import('./custom/PdfStudioView.svelte'),
};
