import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ui from '../vs1-demo/ui/tailwind.config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const v = (name) => `rgb(var(${name}) / <alpha-value>)`;
// Flächen sind im Hologramm-Look nur Tönungen des Akzents, nie Karten.
const tint = (strength) => `rgb(var(--holo-acc) / calc(<alpha-value> * ${strength}))`;
const scale = (name) => ({ ...Object.fromEntries([200, 300, 400, 500, 600, 700].map((k) => [k, v(name)])), 50: tint(0.06), 100: tint(0.1), 800: tint(0.12), 900: tint(0.1), 950: tint(0.08) });

/**
 * Dieselben Klassen wie im Web, andere Farben: Die Cockpit-Seiten kommen
 * unverändert aus apps/vs1-demo/ui, nur die Bedeutung der Farbnamen wechselt.
 * @type {import('tailwindcss').Config}
 */
export default {
  ...ui,
  content: [
    path.join(here, 'src/**/*.{ts,tsx}'),
    path.join(here, '../vs1-demo/ui/src/pages/admin/**/*.{ts,tsx}'),
    path.join(here, '../vs1-demo/ui/src/components/{ui,admin}/**/*.{ts,tsx}'),
  ],
  theme: {
    ...ui.theme,
    extend: {
      ...ui.theme.extend,
      colors: {
        ...ui.theme.extend.colors,
        petrol: scale('--holo-acc'),
        gold: scale('--holo-muted-fill'),
        success: { ...ui.theme.extend.colors.success, 500: v('--holo-ok') },
        warning: { ...ui.theme.extend.colors.warning, 500: v('--holo-warn') },
        error: { ...ui.theme.extend.colors.error, 500: v('--holo-err'), 700: v('--holo-err'), 800: v('--holo-err') },
        surface: {
          DEFAULT: 'transparent',
          secondary: tint(0.07), tertiary: tint(0.14), hover: tint(0.09),
          inverse: v('--color-bg-inverse'),
        },
      },
    },
  },
};
