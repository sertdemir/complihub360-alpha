import { currentEnv } from './env'; // zuerst: legt die Umgebung für den Web-Code ab
import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import i18n from '@ui/i18n/config';
import { AppErrorBoundary } from '@ui/components/ui/AppErrorBoundary';
import '@ui/index.css';
import './hologram.css';
import { App } from './App';
import { guardFetch } from './liveGuard';
import { installLinkBridge } from './native';
import { translate } from './strings';

if (currentEnv.key === 'live') window.fetch = guardFetch(window.fetch.bind(window), () => translate(i18n.resolvedLanguage)('cancelled'));
installLinkBridge();
if (window.location.pathname === '/tray') document.documentElement.classList.add('is-tray');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <React.Suspense fallback={null}><App /></React.Suspense>
      </AppErrorBoundary>
    </MotionConfig>
  </React.StrictMode>,
);
