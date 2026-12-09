import { consumer as c, dev } from '../define';
import type { ToolDef } from '../types';

const tool = (cat: ToolDef['category'], audience: 'consumer' | 'dev', id: string, name: string, icon: string, description: string, custom: string): ToolDef =>
  (audience === 'dev' ? dev : c)(cat, { id, name, icon, description, input: 'none', custom, run: () => '' });

export const interactiveTools: ToolDef[] = [
  tool('utilities', 'consumer', 'stopwatch', 'Stopwatch', 'clock', 'Precise stopwatch with laps and keyboard shortcuts.', 'stopwatch'),
  tool('utilities', 'consumer', 'timer', 'Timer & Countdown', 'clock', 'Set a timer in hours, minutes and seconds, or count down to a date and time — with a sound when it ends.', 'timer'),
  tool('utilities', 'consumer', 'pomodoro-timer', 'Pomodoro Timer', 'clock', 'Focus sessions with short and long breaks.', 'pomodoro'),
  tool('utilities', 'consumer', 'keyboard-tester', 'Keyboard Tester', 'code', 'Press keys to check they work; see key, code and modifiers.', 'keyboard'),
  tool('utilities', 'consumer', 'browser-info', 'Browser Info', 'globe', 'What your browser, screen and device report about themselves.', 'browserinfo'),
  tool('developer', 'dev', 'code-playground', 'HTML / CSS / JS Playground', 'code', 'Write HTML, CSS and JavaScript with a live sandboxed preview and console.', 'playground'),
  tool('developer', 'dev', 'http-client', 'HTTP Client', 'globe', 'Send HTTP requests and inspect the response, headers and timing.', 'httpclient'),
  tool('pdf', 'consumer', 'pdf-viewer', 'PDF Viewer & Presenter', 'file', 'Read a PDF with zoom and text search, or present it full screen as slides.', 'pdfstudio'),
  tool('pdf', 'consumer', 'pdf-organizer', 'PDF Organizer', 'sort', 'See every page as a thumbnail; rotate, delete, duplicate and drag to reorder, then export.', 'pdfstudio'),
  tool('pdf', 'consumer', 'pdf-studio', 'PDF Studio: Edit, Annotate, Sign & Redact', 'file', 'Add text, whiteout and boxes, highlight and draw, sign, and black out sensitive areas — then download.', 'pdfstudio'),
];
