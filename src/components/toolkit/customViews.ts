import type { Component } from 'svelte';

/** Interactive tools that don't fit the input → options → output shape. */
export const CUSTOM_VIEWS: Record<string, () => Promise<{ default: Component<any> }>> = {
  stopwatch: () => import('./custom/StopwatchView.svelte'),
  timer: () => import('./custom/TimerView.svelte'),
  pomodoro: () => import('./custom/PomodoroView.svelte'),
  metronome: () => import('./custom/MetronomeView.svelte'),
  recorder: () => import('./custom/RecorderView.svelte'),
  keyboard: () => import('./custom/KeyboardTesterView.svelte'),
  browserinfo: () => import('./custom/BrowserInfoView.svelte'),
  playground: () => import('./custom/PlaygroundView.svelte'),
  httpclient: () => import('./custom/HttpClientView.svelte'),
  document: () => import('./custom/DocumentView.svelte'),
  scicalc: () => import('./custom/ScientificCalcView.svelte'),
  latex: () => import('./custom/LatexView.svelte'),
  imageeditor: () => import('./custom/ImageEditorView.svelte'),
  legacy: () => import('./custom/LegacyUtilityView.svelte'),
  periodictable: () => import('./custom/PeriodicTableView.svelte'),
  labtimer: () => import('./custom/LabTimerView.svelte'),
  plotstudio: () => import('./custom/PlotStudioView.svelte'),
  molstudio: () => import('./custom/MoleculeStudioView.svelte'),
  labnotebook: () => import('./custom/LabNotebookView.svelte'),
  mechanism: () => import('./custom/MechanismView.svelte'),
  simlab: () => import('./custom/SimLabView.svelte'),
  pdfstudio: () => import('./custom/PdfStudioView.svelte'),
};
