import { describe, expect, it } from "vitest";
import { neuerPlan, type GrossuebungPlan } from "../../src/grossuebung/GrossuebungPlan";
import {
    belegteKreise,
    belegungVon,
    benoetigteKreise,
    bereinigeEinteilung,
    herkunft,
    leitungVon,
    pruefePlan,
    verteile
} from "../../src/grossuebung/verteilung";
import { setzeEinstellung, setzeFeld, setzeKreisFeld } from "../../src/grossuebung/planEingabe";
import { funkrufnameSchluessel } from "../../src/generator/GeneratorValidierung";
import { createSeededRng } from "../../src/utils/random";

const ORTE = ["Oldenburg", "Jever", "Leer", "Emden", "Aurich", "Norden", "Varel", "Brake"];

function plan(teilnehmer: string[], rufgruppen: number, max: number): GrossuebungPlan {
    const p = neuerPlan();
    p.name = "Herbstübung";
    p.teilnehmerText = teilnehmer.join("\n");
    p.leitungBasis = "Heros Wind";
    p.leitungStart = 10;
    p.maxGruppengroesse = max;
    p.kreise = Array.from({ length: rufgruppen }, (_, i) => ({ id: `k${i + 1}`, rufgruppe: `RG-${i + 1}`, leitung: "" }));
    p.vorlagen = ["grundausbildung"];
    return p;
}

/** 50 Teilnehmer: je Ort mehrere Fahrzeuge. */
function fuenfzig(): string[] {
    return Array.from({ length: 50 }, (_, i) => `Heros ${ORTE[i % ORTE.length]} ${20 + Math.floor(i / ORTE.length)}/${10 + i}`);
}

describe("Großübung: Herkunft und Bedarf", () => {
    it("liest die Herkunft als alles vor der Kennzahl", () => {
        expect(herkunft("Heros Oldenburg 16/11")).toBe("heros oldenburg");
        expect(herkunft("heros  OLDENBURG 21/10")).toBe("heros oldenburg");
        expect(herkunft("Florian Musterstadt 11-44-1")).toBe("florian musterstadt");
        expect(herkunft("4711")).toBe("4711");
    });

    it("braucht nur so viele Kreise wie die Maximalgröße verlangt", () => {
        expect(benoetigteKreise(50, 8)).toBe(7);
        expect(benoetigteKreise(16, 8)).toBe(2);
        expect(benoetigteKreise(0, 8)).toBe(0);
        expect(benoetigteKreise(5, 0)).toBe(0);
    });

    it("nummeriert die Übungsleitung durch und lässt eigene Namen zu", () => {
        const p = plan(["A 1"], 3, 8);
        expect(p.kreise.map(k => leitungVon(p, k))).toEqual(["Heros Wind 10", "Heros Wind 11", "Heros Wind 12"]);
        setzeKreisFeld(p, "k2", { feld: "leitung", wert: "  Florian  Leitung " });
        expect(leitungVon(p, p.kreise[1]!)).toBe("Florian Leitung");
        // Der Vorschlag selbst ist kein eigener Eintrag und zählt weiter mit.
        setzeKreisFeld(p, "k2", { feld: "leitung", wert: "Heros Wind 11" });
        expect(p.kreise[1]!.leitung).toBe("");
        setzeFeld(p, "leitungStart", "20");
        expect(leitungVon(p, p.kreise[1]!)).toBe("Heros Wind 21");
    });
});

describe("Großübung: Mischen und Verteilen", () => {
    it("belegt so wenige Rufgruppen wie nötig und verteilt gleichmäßig", () => {
        const p = plan(fuenfzig(), 10, 8);
        const ergebnis = verteile(p, "alle", createSeededRng("a"));
        expect(ergebnis.fehler).toEqual([]);
        p.einteilung = ergebnis.einteilung;
        const belegt = belegteKreise(p);
        expect(belegt.map(k => k.kreis.id)).toEqual(["k1", "k2", "k3", "k4", "k5", "k6", "k7"]);
        const groessen = belegt.map(k => k.teilnehmer.length);
        expect(Math.max(...groessen)).toBeLessThanOrEqual(8);
        expect(Math.max(...groessen) - Math.min(...groessen)).toBeLessThanOrEqual(1);
        expect(belegungVon(p).ohneKreis).toEqual([]);
    });

    it("trennt Teilnehmer gleicher Herkunft, soweit es Kreise gibt", () => {
        const p = plan(fuenfzig(), 10, 8);
        for (const seed of ["a", "b", "c", "d", "e"]) {
            p.einteilung = verteile(p, "alle", createSeededRng(seed)).einteilung;
            for (const kreis of belegteKreise(p)) {
                const zaehler = new Map<string, number>();
                kreis.teilnehmer.forEach(t => zaehler.set(herkunft(t.name), (zaehler.get(herkunft(t.name)) ?? 0) + 1));
                // 6 bis 7 je Ort auf 7 Kreise: keiner muss doppelt sitzen.
                expect(Math.max(...zaehler.values())).toBe(1);
            }
        }
    });

    it("mischt mit anderem Zufall anders", () => {
        const p = plan(fuenfzig(), 10, 8);
        const a = verteile(p, "alle", createSeededRng("a")).einteilung;
        const b = verteile(p, "alle", createSeededRng("b")).einteilung;
        expect(a).not.toEqual(b);
    });

    it("lässt fixierte Teilnehmer beim Mischen an ihrem Platz", () => {
        const p = plan(fuenfzig(), 10, 8);
        const fest = funkrufnameSchluessel(fuenfzig()[0]!);
        p.einteilung = { [fest]: "k9" };
        p.fixiert = [fest];
        const ergebnis = verteile(p, "alle", createSeededRng("x"));
        expect(ergebnis.einteilung[fest]).toBe("k9");
        p.einteilung = ergebnis.einteilung;
        // Der feste Kreis zählt zu den sieben nötigen, es wird kein achter belegt.
        expect(belegteKreise(p)).toHaveLength(7);
    });

    it("teilt mit „nur neue“ nur zu, wer noch keinen Kreis hat", () => {
        const namen = fuenfzig();
        const p = plan(namen.slice(0, 40), 10, 8);
        p.einteilung = verteile(p, "alle", createSeededRng("a")).einteilung;
        const vorher = { ...p.einteilung };
        p.teilnehmerText = namen.join("\n");
        const ergebnis = verteile(p, "nurNeue", createSeededRng("b"));
        expect(ergebnis.fehler).toEqual([]);
        for (const [name, kreis] of Object.entries(vorher)) {
            expect(ergebnis.einteilung[name]).toBe(kreis);
        }
        expect(Object.keys(ergebnis.einteilung)).toHaveLength(50);
        p.einteilung = ergebnis.einteilung;
        expect(Math.max(...belegteKreise(p).map(k => k.teilnehmer.length))).toBeLessThanOrEqual(8);
    });

    it("meldet fehlende Rufgruppen, doppelte Namen und leere Listen", () => {
        expect(verteile(plan(fuenfzig(), 3, 8), "alle").fehler[0]).toContain("brauchst du 7 Rufgruppen, eingetragen sind 3");
        expect(verteile(plan(["A 1", "a  1"], 2, 8), "alle").fehler[0]).toContain("doppelt: A 1");
        expect(verteile(plan([], 2, 8), "alle").fehler[0]).toContain("Trag zuerst");
        const ohneMax = plan(["A 1"], 2, 8);
        setzeFeld(ohneMax, "maxGruppengroesse", "");
        expect(verteile(ohneMax, "alle").fehler.join(" ")).toContain("maximale Gruppengröße");
    });

    it("lehnt mehr feste Teilnehmer ab, als in einen Kreis passen", () => {
        const namen = ["A 1", "B 1", "C 1", "D 1"];
        const p = plan(namen, 3, 2);
        p.einteilung = Object.fromEntries(namen.slice(0, 3).map(n => [funkrufnameSchluessel(n), "k1"]));
        p.fixiert = Object.keys(p.einteilung);
        expect(verteile(p, "alle").fehler[0]).toContain("In RG-1 stehen schon mehr als 2 Teilnehmer fest");
    });

    it("räumt Einteilung und Fixierung auf, wenn Teilnehmer oder Kreise wegfallen", () => {
        const p = plan(["A 1", "B 1"], 2, 8);
        p.einteilung = { "a 1": "k1", "b 1": "k2", "c 1": "k1" };
        p.fixiert = ["a 1", "c 1"];
        p.kreise = p.kreise.filter(k => k.id !== "k2");
        bereinigeEinteilung(p);
        expect(p.einteilung).toEqual({ "a 1": "k1" });
        expect(p.fixiert).toEqual(["a 1"]);
    });
});

describe("Großübung: Prüfung vor dem Generieren", () => {
    function fertig(): GrossuebungPlan {
        const p = plan(["Heros Leer 21/10", "Heros Jever 21/10", "Heros Emden 21/10", "Heros Aurich 21/10"], 2, 2);
        p.einteilung = verteile(p, "alle", createSeededRng("a")).einteilung;
        return p;
    }

    it("lässt einen vollständigen Plan durch", () => {
        expect(pruefePlan(fertig())).toEqual([]);
    });

    it("nennt alles, was fehlt", () => {
        const p = fertig();
        p.name = " ";
        p.datum = "";
        p.vorlagen = [];
        p.leitungBasis = "";
        p.kreise[1]!.rufgruppe = "rg-1";
        setzeEinstellung(p, "spruecheProTeilnehmer", 2);
        const text = pruefePlan(p).join("\n");
        expect(text).toContain("Namen");
        expect(text).toContain("Datum");
        expect(text).toContain("Rufgruppe darf nur einmal");
        expect(text).toContain("Übungsleitung fehlt");
        expect(text).toContain("Funkspruch-Vorlage");
        expect(text).toContain("Zu wenig");
    });

    it("meldet nicht eingeteilte Teilnehmer und überfüllte Kreise", () => {
        const p = fertig();
        p.teilnehmerText += "\nHeros Norden 21/10";
        expect(pruefePlan(p).join("\n")).toContain("1 Teilnehmer haben noch keinen Kreis: Heros Norden 21/10");
        p.einteilung[funkrufnameSchluessel("Heros Norden 21/10")] = "k1";
        expect(pruefePlan(p).join("\n")).toContain("RG-1: 3 Teilnehmer, erlaubt sind höchstens 2");
        p.einteilung = {};
        expect(pruefePlan(p).join("\n")).toContain("noch nicht auf die Rufgruppen verteilt");
    });

    it("prüft die Kreisgröße gegen das Szenario und die X-Zeit", () => {
        const p = fertig();
        p.quelle = "szenario";
        expect(pruefePlan(p).join("\n")).toContain("Wähle ein Szenario");
        p.szenarioSlug = "unwetter-sturm";
        const szenario = { titel: "Sturm", minTeilnehmer: 3, straenge: [{}, {}, {}, {}] } as never;
        expect(pruefePlan(p, szenario).join("\n")).toContain("für 3 bis 4 Teilnehmer ausgelegt");
        setzeEinstellung(p, "spielModus", "xZeit");
        setzeEinstellung(p, "xZeitIntervallMinuten", 0);
        expect(pruefePlan(p).join("\n")).toContain("X-Zeit");
    });

    it("erkennt die Übungsleitung in der Teilnehmerliste ihres Kreises", () => {
        const p = fertig();
        const kreis = belegteKreise(p)[0]!;
        setzeKreisFeld(p, kreis.kreis.id, { feld: "leitung", wert: kreis.teilnehmer[0]!.name });
        expect(pruefePlan(p).join("\n")).toContain("steht auch als Teilnehmer");
    });

    it("weist unbekannte Felder und falsche Typen ab", () => {
        const p = fertig();
        expect(setzeFeld(p, "gibtEsNicht", "x")).toBe(false);
        expect(setzeKreisFeld(p, "k99", { feld: "rufgruppe", wert: "x" })).toBe(false);
        expect(setzeEinstellung(p, "anmeldungAktiv", "ja")).toBe(false);
        expect(setzeEinstellung(p, "gibtEsNicht", 1)).toBe(false);
        expect(setzeKreisFeld(p, "k1", { feld: "rufgruppe", wert: "Neu" })).toBe(true);
        expect(p.kreise[0]!.rufgruppe).toBe("Neu");
    });
});
