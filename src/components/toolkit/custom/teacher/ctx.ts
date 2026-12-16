import type { ClassData, Grade, Store, Student } from '../../../../lib/toolkit/teacher-core';
import type { Page } from '../../../../lib/toolkit/print-core';

/** What the Teacher Hub shell shares with every section. */
export interface Hub {
  store: Store;
  readonly c: ClassData;
  readonly sorted: Student[];
  readonly grades: Map<string, Grade>;
  /** A pending request from a menu or the command palette that a section picks up and clears. */
  intent: string;
  /** The student whose profile is open in the Students section. */
  profile: string;
  say(text: string, kind?: 'ok' | 'err'): void;
  guard<R>(fn: () => R): R | undefined;
  go(tab: string): void;
  pdf(pages: Page[], name: string): Promise<void>;
  dl(blob: Blob, name: string): void;
  csvDl(text: string, name: string): void;
  pctTxt(v: number | null | undefined, digits?: number): string;
  colour(p: number | null): string;
}
export const HUB = Symbol('teacher-hub');
