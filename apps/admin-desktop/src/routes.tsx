import { lazy, type ComponentType } from 'react';

// Dieselben Seiten wie im Web (apps/vs1-demo/ui/src/App.tsx). parity.test.ts
// vergleicht beide Listen: kommt im Web eine Admin-Route dazu, wird der Test rot.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => ({ name, Page: lazy(() => load().then((m) => ({ default: m[name] }))) });

export const ROUTES = [
  { path: 'admin', ...page(() => import('@ui/pages/admin/cockpit/TodayPage'), 'TodayPage') },
  { path: 'admin/finance', ...page(() => import('@ui/pages/admin/cockpit/FinancePage'), 'FinancePage') },
  { path: 'admin/leads', ...page(() => import('@ui/pages/admin/cockpit/LeadsPage'), 'LeadsPage') },
  { path: 'admin/demand', ...page(() => import('@ui/pages/admin/cockpit/DemandPage'), 'DemandPage') },
  { path: 'admin/supply', ...page(() => import('@ui/pages/admin/cockpit/SupplyPage'), 'SupplyPage') },
  { path: 'admin/quality', ...page(() => import('@ui/pages/admin/cockpit/QualityPage'), 'QualityPage') },
  { path: 'admin/system', ...page(() => import('@ui/pages/admin/cockpit/SystemPage'), 'SystemPage') },
  { path: 'admin/privacy', ...page(() => import('@ui/pages/admin/cockpit/PrivacyPage'), 'PrivacyPage') },
  { path: 'admin/audit', ...page(() => import('@ui/pages/admin/cockpit/AuditPage'), 'AuditPage') },
  { path: 'admin/providers', ...page(() => import('@ui/pages/admin/AdminProvidersPage'), 'AdminProvidersPage') },
  { path: 'admin/providers/:key', ...page(() => import('@ui/pages/admin/AdminProviderReviewPage'), 'AdminProviderReviewPage') },
  { path: 'admin/applications', ...page(() => import('@ui/pages/admin/AdminApplicationsPage'), 'AdminApplicationsPage') },
  { path: 'admin/api-access', ...page(() => import('@ui/pages/admin/AdminApiAccessPage'), 'AdminApiAccessPage') },
];
