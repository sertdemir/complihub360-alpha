import type { NavigateFunction } from 'react-router-dom';
import { create } from 'zustand';
import { ADMIN_NAV } from '@ui/components/admin/adminNav';
import { useAuthStore } from '@ui/store/useAuthStore';
import { announceEnvChange } from '../native';
import { currentEnv, isConfigured, storeEnv, type EnvKey } from '../env';

export const NAV_ITEMS = ADMIN_NAV.flatMap((g) => g.items);
export const pathOf = (lang: string, to: string) => `/${lang}/admin${to ? `/${to}` : ''}`;

export const usePalette = create<{ open: boolean; setOpen: (o: boolean) => void }>((set) => ({ open: false, setOpen: (open) => set({ open }) }));

/** Umgebung wechseln: merken, das andere Fenster benachrichtigen, neu laden. */
export async function switchEnv(k: EnvKey, from: 'main' | 'tray' = 'main') {
  if (k === currentEnv.key || !isConfigured(k)) return;
  storeEnv(k);
  await announceEnvChange(from);
  window.location.reload();
}

export async function signOut(navigate: NavigateFunction, lang: string) {
  await useAuthStore.getState().logout();
  navigate(pathOf(lang, ''));
}
