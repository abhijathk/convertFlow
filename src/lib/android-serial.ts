// USB serial for the Android section apps. Android's WebView has no Web Serial, so hardwareFlow's native layer
// (scripts/apply-android-native.mjs) reads USB serial adapters (CDC-ACM, FTDI, CP210x, CH34x, PL2303) through
// Android's USB host API and streams the bytes here. This wraps that bridge in the same Port shape the web uses,
// so the bus simulator's receive code runs unchanged.
import type { Port, SerialBrowser, SerialOptions } from './toolkit/bus-serial';

interface UsbBridge {
  usbSerialAvailable?(): boolean;
  usbSerialOpen?(baud: number, dataBits: number, stopBits: number, parity: string): void;
  usbSerialClose?(): void;
  keepScreenOn?(on: boolean): void;
}
type W = Window & { AndroidBars?: UsbBridge; __usbSerialData?: (b64: string) => void; __usbSerialEvent?: (type: string, msg: string) => void };

const bridge = (): UsbBridge | undefined => (typeof window === 'undefined' ? undefined : (window as W).AndroidBars);

/** A Web Serial stand-in backed by the Android app, or undefined in a browser */
export function androidSerial(): SerialBrowser['serial'] {
  const b = bridge();
  if (!b?.usbSerialAvailable?.() || !b.usbSerialOpen) return undefined;
  return { requestPort: async () => makePort(b) };
}

export function keepScreenOn(on: boolean): void { try { bridge()?.keepScreenOn?.(on); } catch { /* not in the app */ } }

function makePort(b: UsbBridge): Port {
  const w = window as W;
  let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
  let info: { usbVendorId?: number; usbProductId?: number } = {};
  const readable = new ReadableStream<Uint8Array>({ start(c) { ctrl = c; }, cancel() { b.usbSerialClose?.(); } });
  return {
    readable,
    getInfo: () => info,
    open(o: SerialOptions) {
      return new Promise<void>((resolve, reject) => {
        let opened = false;
        w.__usbSerialEvent = (type, msg) => {
          if (type === 'open') { const [v, p] = msg.split(':').map(x => parseInt(x, 16)); info = { usbVendorId: v, usbProductId: p }; opened = true; resolve(); }
          else if (type === 'error') { const e = new Error(msg); if (!opened) reject(e); else try { ctrl?.error(e); } catch { /* already closed */ } }
          else if (type === 'closed') { try { ctrl?.close(); } catch { /* already closed */ } }
        };
        w.__usbSerialData = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); try { ctrl?.enqueue(u); } catch { /* closed */ } };
        b.usbSerialOpen!(o.baudRate, o.dataBits, o.stopBits, o.parity);
      });
    },
    async close() { b.usbSerialClose?.(); },
  };
}
