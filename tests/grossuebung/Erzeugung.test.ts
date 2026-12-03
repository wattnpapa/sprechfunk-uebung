import { describe, expect, it, vi } from "vitest";
import { neuerPlan, type GrossuebungPlan } from "../../src/grossuebung/GrossuebungPlan";
import { belegteKreise, verteile } from "../../src/grossuebung/verteilung";
import { baueUebung, erzeugeUebungen, uebungsName } from "../../src/grossuebung/erzeugung";
import {
    ergebnisIstAktuell,
    renderAushang,
    renderEinteilung,
    renderErgebnis,
    renderFehler,
    renderGeruest,
    renderKreisZeilen,
    renderZaehler,
    speicherStandText
} from "../../src/grossuebung/GrossuebungView";
import { GenerationService } from "../../src/services/GenerationService";
import { createSeededRng } from "../../src/utils/random";
import type { FunkUebung } from "../../src/models/FunkUebung";

const SPRUECHE = Array.from({ length: 200 }, (_, i) => `Lagemeldung Nummer ${i + 1} vom Einsatzabschnitt.`);

function plan(): GrossuebungPlan {
    const p = neuerPlan();
    p.name = "Herbstübung";
    p.datum = "2027-03-06";
    p.teilnehmerText = ["Leer", "Jever", "Emden", "Aurich", "Norden", "Varel"]
        .map((ort, i) => `Heros ${ort} 21/10${i === 0 ? "; Zugtrupp <1>" : ""}`).join("\n");
    p.leitungBasis = "Heros Wind";
    p.leitungStart = 10;
    p.maxGruppengroesse = 3;
    p.kreise = ["RG-1", "RG-2", "RG-3"].map((rufgruppe, i) => ({ id: `k${i + 1}`, rufgruppe, leitung: "" }));
    p.vorlagen = ["grundausbildung"];
    p.einstellungen.loesungswort = "central";
    p.einteilung = verteile(p, "alle", createSeededRng("a")).einteilung;
    return p;
}

function dienste(saveUebung = vi.fn(async (_: FunkUebung) => undefined)) {
    return {
        generationService: new GenerationService(),
        speicher: { saveUebung, isUebungCodeVergeben: vi.fn(async () => false) },
        buildInfo: "test"
    };
}

describe("Großübung: Übungen erzeugen", () => {
    it("baut je Kreis eine vollständige Übung mit Namen, Rufgruppe und Leitung", () => {
        const p = plan();
        const [kreis] = belegteKreise(p);
        const uebung = baueUebung(p, kreis!, { funksprueche: SPRUECHE }, dienste());
        expect(uebung.name).toBe("Herbstübung – RG-1");
        expect(uebungsName(p, " RG-1 ")).toBe("Herbstübung – RG-1");
        expect(uebung.rufgruppe).toBe("RG-1");
        expect(uebung.leitung).toBe("Heros Wind 10");
        expect(uebung.teilnehmerListe).toHaveLength(3);
        expect(uebung.datum.toISOString().slice(0, 10)).toBe("2027-03-06");
        expect(uebung.buildVersion).toBe("test");
        expect(uebung.verwendeteVorlagen).toEqual(["grundausbildung"]);
        expect(uebung.uebungCode).toMatch(/^[A-Z2-9]{6}$/);
        expect(Object.keys(uebung.teilnehmerIds)).toHaveLength(3);
        for (const name of uebung.teilnehmerListe) {
            expect(uebung.nachrichten[name]?.length).toBe(10);
        }
        // Ein Lösungswort für den ganzen Kreis.
        expect(new Set(Object.values(uebung.loesungswoerter)).size).toBe(1);
    });

    it("übernimmt den Stellennamen", () => {
        const p = plan();
        const kreis = belegteKreise(p).find(k => k.teilnehmer.some(t => t.stelle !== ""))!;
        const uebung = baueUebung(p, kreis, { funksprueche: SPRUECHE }, dienste());
        expect(uebung.teilnehmerStellen).toEqual({ "Heros Leer 21/10": "Zugtrupp <1>" });
    });

    it("speichert alle Kreise und meldet den Fortschritt", async () => {
        const p = plan();
        const d = dienste();
        const fortschritt = vi.fn();
        const lauf = await erzeugeUebungen({ plan: p, kreise: belegteKreise(p), quelle: { funksprueche: SPRUECHE } }, d, fortschritt);
        expect(lauf.gescheitertBei).toBeUndefined();
        expect(lauf.ergebnisse.map(r => r.rufgruppe)).toEqual(["RG-1", "RG-2"]);
        expect(lauf.ergebnisse.map(r => r.leitung)).toEqual(["Heros Wind 10", "Heros Wind 11"]);
        expect(new Set(lauf.ergebnisse.map(r => r.uebungId)).size).toBe(2);
        expect(d.speicher.saveUebung).toHaveBeenCalledTimes(2);
        expect(fortschritt).toHaveBeenLastCalledWith(2, 2);
    });

    it("behält bei einem Speicherfehler die schon gespeicherten Übungen", async () => {
        const p = plan();
        const save = vi.fn(async (_: FunkUebung) => undefined).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("offline"));
        const fehler = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const lauf = await erzeugeUebungen({ plan: p, kreise: belegteKreise(p), quelle: { funksprueche: SPRUECHE } }, dienste(save));
        fehler.mockRestore();
        expect(lauf.ergebnisse).toHaveLength(1);
        expect(lauf.gescheitertBei).toBe("RG-2");
    });

    it("bricht ab, wenn kein freier Übungscode zu finden ist", async () => {
        const p = plan();
        const d = dienste();
        d.speicher.isUebungCodeVergeben = vi.fn(async () => true);
        const fehler = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const lauf = await erzeugeUebungen({ plan: p, kreise: belegteKreise(p), quelle: { funksprueche: SPRUECHE } }, d);
        fehler.mockRestore();
        expect(lauf).toEqual({ ergebnisse: [], gescheitertBei: "RG-1" });
        expect(d.speicher.saveUebung).not.toHaveBeenCalled();
    });
});

describe("Großübung: Markup", () => {
    it("zeichnet das Gerüst mit maskierten Eingaben", () => {
        const p = plan();
        p.name = "Übung <b>";
        const html = renderGeruest(p);
        expect(html).toContain("value=\"Übung &lt;b&gt;\"");
        expect(html).toContain("data-aktion=\"generieren\"");
        expect(html).toContain("id=\"guKreisZeilen\"");
        expect(renderKreisZeilen(p)).toContain("value=\"Heros Wind 11\"");
    });

    it("zählt Bedarf und eingetragene Rufgruppen", () => {
        const p = plan();
        expect(renderZaehler(p)).toBe("6 Teilnehmer, höchstens 3 je Kreis: 2 Kreise nötig, 3 Rufgruppen eingetragen.");
        p.kreise = p.kreise.slice(0, 1);
        expect(renderZaehler(p)).toContain("eingetragen ist 1 Rufgruppe.");
        p.teilnehmerText = "";
        expect(renderZaehler(p)).toBe("Noch keine Teilnehmer eingetragen.");
    });

    it("zeigt Kreise, freie Rufgruppen und nicht Eingeteilte", () => {
        const p = plan();
        const html = renderEinteilung(p);
        expect(html.match(/data-testid="gu-kreis"/g)).toHaveLength(2);
        expect(html).toContain("Nicht belegt: RG-3");
        expect(html).toContain("Zugtrupp &lt;1&gt;");
        p.teilnehmerText += "\nHeros Brake 21/10";
        expect(renderEinteilung(p)).toContain("Noch nicht eingeteilt");
        p.teilnehmerText = "";
        expect(renderEinteilung(p)).toContain("dann lässt sich hier mischen");
    });

    it("listet erzeugte Übungen und erkennt einen veralteten Stand", async () => {
        const p = plan();
        expect(renderErgebnis(p, "https://example.org/")).toBe("");
        const lauf = await erzeugeUebungen({ plan: p, kreise: belegteKreise(p), quelle: { funksprueche: SPRUECHE } }, dienste());
        p.ergebnis = lauf.ergebnisse;
        expect(ergebnisIstAktuell(p)).toBe(true);
        const html = renderErgebnis(p, "https://example.org/");
        expect(html.match(/data-testid="gu-ergebnis-zeile"/g)).toHaveLength(2);
        expect(html).toContain(`https://example.org/#/uebungsleitung/${p.ergebnis[0]!.uebungId}`);
        expect(html).not.toContain("alert-warning");

        p.leitungStart = 20;
        expect(ergebnisIstAktuell(p)).toBe(false);
        expect(renderErgebnis(p, "")).toContain("seit dem Generieren geändert");

        p.ergebnis = p.ergebnis.slice(0, 1);
        expect(renderErgebnis(p, "")).toContain("Für RG-2 gibt es noch keine Übung");
    });

    it("baut Aushang, Fehlerliste und Speicherstand", () => {
        const p = plan();
        const aushang = renderAushang(p);
        expect(aushang).toContain("<h2>RG-1</h2>");
        expect(aushang).toContain("Übungsleitung: <strong>Heros Wind 10</strong>");
        expect(aushang).toContain("6.3.2027");
        expect(renderFehler([])).toBe("");
        expect(renderFehler(["a <b>"])).toContain("<li>a &lt;b&gt;</li>");
        expect(speicherStandText(p, false)).toContain("lässt das Speichern nicht zu");
        expect(speicherStandText(neuerPlan(), false)).toContain("über mehrere Tage");
        p.gespeichertAm = "2026-12-03T10:00:00.000Z";
        expect(speicherStandText(p, true)).toContain("In diesem Browser gespeichert: ");
    });
});
