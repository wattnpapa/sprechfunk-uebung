// =========================
// UI / Theme / Header Logic
// =========================

import { initUebungsleitung } from "./uebungsleitung";
import { initTeilnehmer } from "./teilnehmer/init";
import { router } from "./core/router";
import { store } from "./state/store";
import { GeneratorController } from "./generator";
import { admin } from "./admin/index";
import { firebaseConfig } from "./firebase-config.js";
import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
// Archivo: Grotesk in der DIN-Linie, Formenwelt der BOS-Fahrzeug- und
// Schilderbeschriftung. Bewusst statt Inter.
import "@fontsource-variable/archivo";
// Antonio: kondensierte Grotesk für das LCARS-Theme, nahe an der
// Okuda-Beschriftung der Sternenflotten-Konsolen.
import "@fontsource-variable/antonio";
import "bootstrap/dist/js/bootstrap.bundle.min.js";
import { NatoClock } from "./core/NatoClock";
import { ThemeManager } from "./core/ThemeManager";
import { AppView } from "./core/AppView";
import { FooterView } from "./core/FooterView";
import { AenderungenDialog } from "./core/AenderungenDialog";
import { featureFlags } from "./services/featureFlags";
import { errorMonitoring } from "./services/errorMonitoring";
import { initFirebaseClient } from "./services/firebaseClient";
import { vorladenPdfGenerator } from "./services/pdfGeneratorLazy";
import { registriereServiceWorker } from "./core/serviceWorker";
import { abonniereRoutenwechsel, brauchtDruckteil } from "./core/routenStart";
import { initOfflineStandHinweis } from "./core/OfflineStandHinweis";
import { uiFeedback } from "./core/UiFeedback";

// Registriert die genutzten Chart.js-Bausteine (Bar + Scatter) einmalig.
import { initChartTheme } from "./core/chart";
import type { Chart } from "chart.js";

declare global {
    interface Window {
        chart: Chart;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        app: any;
        admin: typeof admin;
    }
}

// Initialize Core Components
const appView = new AppView();
const natoClock = new NatoClock();
const themeManager = new ThemeManager();
const footerView = new FooterView();
let appBuildVersion = "dev";

// Der Titel aus index.html traegt die Suchbegriffe der Startseite. Er wird vor
// dem ersten Routing gesichert, damit die Generator-Ansicht ihn behaelt; die
// uebrigen Ansichten stehen ohnehin auf noindex und brauchen nur einen kurzen
// Arbeitstitel im Browser-Tab.
const startseitenTitel = typeof document === "undefined" ? "" : document.title;

function getPageTitle(mode: string): string {
    switch (mode) {
        case "admin":
            return "Sprechfunkuebung - Admin";
        case "uebungsleitung":
            return "Sprechfunkuebung - Uebungsleitung";
        case "teilnehmer":
            return "Sprechfunkuebung - Teilnehmer";
        case "grossuebung":
            return "Sprechfunkuebung - Großübung planen";
        case "generator":
        default:
            return startseitenTitel || "Sprechfunkuebung - Generator";
    }
}

function updateSeoIndexing(mode: string, params: string[]): void {
    const robotsMeta = document.querySelector("meta[name=\"robots\"]");
    if (!robotsMeta) {
        return;
    }

    const shouldIndex = mode === "generator" && params.length === 0;
    robotsMeta.setAttribute(
        "content",
        shouldIndex
            ? "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1"
            : "noindex,nofollow,noarchive"
    );
}

async function loadBuildVersion(): Promise<void> {
    const isLocal = ["localhost", "127.0.0.1", "0.0.0.0"].includes(window.location.hostname);
    if (isLocal) {
        appBuildVersion = "dev";
    } else {
        try {
            const response = await fetch("build.json");
            const data = await response.json();
            appBuildVersion = `${data.buildDate}-${data.runNumber}-${data.commit}`;
        } catch {
            appBuildVersion = "dev";
        }
    }

    footerView.setVersion(appBuildVersion);
}

// Initialize Firebase
const db = initFirebaseClient(firebaseConfig);
featureFlags.init();
errorMonitoring.init({
    getMode: () => store.getState().mode,
    getVersion: () => appBuildVersion
});
store.setState({ db });

// Main Routing Logic
function handleRoute(): void {
    const { mode, params } = router.parseHash();
    const pageTitle = getPageTitle(mode);
    document.title = pageTitle;
    updateSeoIndexing(mode, params);

    store.setState({ mode });

    if (!db) {
        console.warn("⚠️ DB noch nicht initialisiert");
        return;
    }

    // Update UI based on mode
    appView.applyAppMode(mode);

    // Teilnehmer, Übungsleitung und ein Generator-Ergebnis brauchen Vordruck
    // und Ausdrucke gerade dann, wenn das Netz wackelt: den Druckteil
    // vorladen, solange Netz da ist (THW-Review 2026-10-05, offline P1-1).
    if (brauchtDruckteil(mode, params)) {
        globalThis.setTimeout(vorladenPdfGenerator, 1500);
    }

    // Dispatch to specific controllers
    if (mode === "uebungsleitung") {
        const uebungId = params[0];
        footerView.setUebungId(uebungId || "-");
        if (uebungId) {
            store.setState({ aktuelleUebungId: uebungId });
        }
        // Auch ohne ID: die Übungsleitung zeigt dann ihre Fehlerseite mit
        // Weiter-Wegen statt leerer Karten (THW-Review 2026-10-05, error-recovery P3-4).
        initUebungsleitung(db);
        return;
    }

    if (mode === "teilnehmer") {
        footerView.setUebungId(params[0] || "-");
        initTeilnehmer(db);
        return;
    }

    if (mode === "admin") {
        footerView.setUebungId("-");
        admin.setDb(db);
        admin.ladeAlleUebungen();
        admin.renderUebungsStatistik();
        return;
    }

    if (mode === "grossuebung") {
        footerView.setUebungId("-");
        // Die Maske braucht nur, wer eine Großübung plant: eigener Chunk.
        import("./grossuebung")
            .then(modul => modul.initGrossuebung(db))
            .catch((error: unknown) => {
                console.error("Großübung konnte nicht geladen werden:", error);
                uiFeedback.error("Die Großübungs-Planung konnte nicht geladen werden. Prüfe die Internetverbindung und lade die Seite neu.");
            });
        return;
    }

    // Fallback: Generator
    const generator = GeneratorController.getInstance();
    generator.handleRoute(params);
}

// Bootstrap Application
window.addEventListener("DOMContentLoaded", () => {
    natoClock.init();
    themeManager.init();
    // Diagrammfarben aus dem Theme, Neuzeichnen beim Theme-Wechsel.
    initChartTheme();
    appView.initModals();
    appView.initGlobalListeners();
    initOfflineStandHinweis();
    new AenderungenDialog().init(document.getElementById("aenderungenModal"));
    // Routing sofort starten: Die Ansicht darf nicht auf den build.json-Fetch
    // warten, sonst springt der Einstiegstext nach dem ersten Paint (CLS) und
    // die Startseite rendert einen Netzwerk-Roundtrip später als nötig. Die
    // Versionsanzeige im Footer läuft parallel hinterher.
    handleRoute();
    void loadBuildVersion();
    registriereServiceWorker();
});

// Nur echte Wechsel: Die erste Route startet oben im DOMContentLoaded. Vorher
// lief sie doppelt (subscribe ruft sofort auf), jede Ansicht wurde zweimal
// gebunden – ein Klick auf „Debrief PDF“ lud die Datei zweimal herunter
// (THW-Review 2026-10-05, offline P3-4).
abonniereRoutenwechsel(router, () => handleRoute());

// Expose globals for legacy/inline usage
window.admin = admin;
