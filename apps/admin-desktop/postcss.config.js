import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Konfiguration mit festem Pfad: Vite wird auch aus dem Repo-Root gestartet.
const here = path.dirname(fileURLToPath(import.meta.url));
export default { plugins: { tailwindcss: { config: path.join(here, 'tailwind.config.js') }, autoprefixer: {} } };
