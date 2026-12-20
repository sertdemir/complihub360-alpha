import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "framer-motion";
import App from "./App";
import { AppErrorBoundary } from "./components/ui/AppErrorBoundary";
import "./index.css";
import "./i18n/config";
import { rulePreviewEnabled } from "./lib/rulePreview";

// Punkt 4 (18.10.2026): ch360_last_session_id wurde geschrieben, aber nie
// gelesen — und die Speicher-Seite nannte dafuer einen Zweck, den es nicht gab.
// Der Schreiber ist weg; was noch in Browsern liegt, raeumen wir hier weg.
try { localStorage.removeItem("ch360_last_session_id"); } catch { /* kein Speicher */ }

// Testansicht (?rulepreview=1) auf JEDER Einstiegsseite merken, nicht erst
// dort, wo sie gelesen wird: Wer die Startseite mit dem Schalter oeffnet und
// eine Frage absendet, kommt auf /search nur mit ?q= an (Fachpruefung
// 20.12.2026). Wirkt weiter nur im Test-Build und nur fuer Testkonten.
rulePreviewEnabled();

ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
        {/* prefers-reduced-motion wurde von 26 whileInView-Reveals ignoriert; nur
            2 von 40 Dateien fragten useReducedMotion selbst ab. reducedMotion="user"
            gilt global fuer JEDE motion-Komponente: framer-motion laesst dann
            Transform- und Layout-Animationen weg und behaelt nur Opacity — genau
            die Trennung, auf die es ankommt, denn Bewegung loest vestibulaere
            Beschwerden aus, ein Einblenden nicht. Eine Zeile statt 38 Dateien. */}
        <MotionConfig reducedMotion="user">
            <AppErrorBoundary>
                <React.Suspense fallback={null}>
                    <App />
                </React.Suspense>
            </AppErrorBoundary>
        </MotionConfig>
    </React.StrictMode>
);