import { create } from 'zustand';

/** Darstellung: Frost (hell), Graphit (dunkel) oder Dock (dunkel, Leiste unten statt Sidebar). */
export type Look = 'frost' | 'graphit' | 'dock';
export const LOOKS: Look[] = ['frost', 'graphit', 'dock'];
const KEY = 'c360-desktop-look';

function apply(look: Look) {
  const root = document.documentElement;
  root.classList.add('holo');
  root.classList.toggle('dark', look !== 'frost');
  root.style.colorScheme = look === 'frost' ? 'light' : 'dark';
  root.dataset.look = look;
}
function initial(): Look {
  let v: string | null = null;
  try { v = localStorage.getItem(KEY); } catch { /* kein Speicher */ }
  const look = LOOKS.includes(v as Look) ? (v as Look) : 'graphit';
  apply(look);
  return look;
}
export const useLook = create<{ look: Look; setLook: (l: Look) => void; cycle: () => void }>((set, get) => ({
  look: initial(),
  setLook: (look) => { try { localStorage.setItem(KEY, look); } catch { /* kein Speicher */ } apply(look); set({ look }); },
  cycle: () => get().setLook(LOOKS[(LOOKS.indexOf(get().look) + 1) % LOOKS.length]),
}));
