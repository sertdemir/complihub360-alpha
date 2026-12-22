import { invoke, isTauri } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { fetch as macFetch } from '@tauri-apps/plugin-http';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { openUrl } from '@tauri-apps/plugin-opener';

// ─── Brücke zum Mac ──────────────────────────────────────────────────────────
// Alles, was nur die App kann. Im Browser (Entwicklung, Tests, Screenshots)
// tun diese Funktionen nichts, die Oberfläche läuft trotzdem.

export const inApp = isTauri();

/** Sitzung im macOS-Schlüsselbund, getrennt je Umgebung. */
export function keychainStorage(env: string) {
  const account = (key: string) => `${env}:${key}`;
  return {
    getItem: (key: string) => invoke<string | null>('secret_get', { account: account(key) }),
    setItem: (key: string, value: string) => invoke<void>('secret_set', { account: account(key), value }),
    removeItem: (key: string) => invoke<void>('secret_delete', { account: account(key) }),
  };
}

export async function notify(title: string, body: string) {
  if (!inApp) return;
  if (!(await isPermissionGranted()) && (await requestPermission()) !== 'granted') return;
  sendNotification({ title, body });
}

/** Zahl in Menüleiste und am Dock-Symbol. */
export async function setBadge(count: number) {
  if (!inApp) return;
  await Promise.all([invoke('set_tray_count', { count }), getCurrentWindow().setBadgeCount(count || undefined)]);
}

/** Aus dem Menüleisten-Fenster: Cockpit nach vorn holen und dorthin springen. */
export async function openCockpit(to: string) {
  if (!inApp) { window.location.assign(to); return; }
  await emitTo('main', 'navigate', to);
  await invoke('show_main');
}

/** Umgebung gewechselt: das andere Fenster lädt neu, damit beide dieselbe zeigen. */
export async function announceEnvChange(from: 'main' | 'tray') {
  if (inApp) await emitTo(from === 'main' ? 'tray' : 'main', 'env-changed', null);
}

export function onNative<T>(event: string, cb: (payload: T) => void): () => void {
  if (!inApp) return () => {};
  const off = listen<T>(event, (e) => cb(e.payload));
  return () => { void off.then((f) => f()); };
}

/** Adresse im Standardbrowser des Mac öffnen. */
export function openInBrowser(url: string) {
  if (inApp) void openUrl(url);
  else window.open(url, '_blank', 'noopener');
}

/**
 * Zwei Dinge kann die Web-Ansicht des Mac nicht selbst: Dateien aus einem
 * blob:-Link sichern (CSV-Export) und Links im Browser öffnen (Dokumente im
 * Dossier). Die Seiten bleiben unverändert, die App fängt beides ab.
 */
export function installLinkBridge() {
  if (!inApp) return;
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download && this.href.startsWith('blob:')) {
      const name = this.download;
      void fetch(this.href).then((r) => r.text()).then((content) => invoke('save_download', { name, content }))
        .catch((e) => console.error('CSV konnte nicht gesichert werden', e));
      return;
    }
    click.call(this);
  };
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
    if (a && /^https:/.test(a.href)) { e.preventDefault(); void openUrl(a.href); }
  });
}

/**
 * Anfragen an die eigene API schickt der Mac-Teil, nicht die Web-Ansicht. Damit
 * hängt die App nicht an ALLOWED_ORIGINS (gedacht für fremde Websites im
 * Browser); geschützt bleibt die API durch Anmeldung und Admin-Rolle. Welche
 * Adressen erlaubt sind, steht in src-tauri/capabilities/default.json.
 */
export function apiFetch(web: typeof fetch, mac: typeof fetch, apiUrl: string): typeof fetch {
  return (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    return (apiUrl && url.startsWith(`${apiUrl}/api/`) ? mac : web)(input, init);
  };
}
export function installApiFetch(apiUrl: string) {
  if (inApp) window.fetch = apiFetch(window.fetch.bind(window), macFetch as typeof fetch, apiUrl);
}
