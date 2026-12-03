import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
    PLAN_SCHLUESSEL,
    doppelteTeilnehmer,
    ladePlan,
    leseTeilnehmer,
    neuerPlan,
    planHatInhalt,
    pruefePlanDaten,
    speicherePlan,
    verwerfePlan
} from "../../src/grossuebung/GrossuebungPlan";

function fakeSpeicher(): Storage {
    const daten = new Map<string, string>();
    return {
        getItem: (k: string) => daten.get(k) ?? null,
        setItem: (k: string, v: string) => void daten.set(k, v),
        removeItem: (k: string) => void daten.delete(k)
    } as unknown as Storage;
}

describe("Großübung: Plan im localStorage", () => {
    beforeEach(() => {
        (globalThis as { localStorage?: Storage }).localStorage = fakeSpeicher();
    });
    afterEach(() => {
        delete (globalThis as { localStorage?: Storage }).localStorage;
    });

    it("liest Teilnehmer zeilenweise, Stelle hinter Semikolon oder Tabulator", () => {
        expect(leseTeilnehmer("Heros  Leer 21/10 ; Zugtrupp\r\n\n  \nFlorian A 1\tGruppe 1\nSama 3")).toEqual([
            { name: "Heros Leer 21/10", stelle: "Zugtrupp" },
            { name: "Florian A 1", stelle: "Gruppe 1" },
            { name: "Sama 3", stelle: "" }
        ]);
    });

    it("findet doppelte Funkrufnamen ohne Rücksicht auf Schreibweise", () => {
        expect(doppelteTeilnehmer(leseTeilnehmer("A 1\na  1\nB 2"))).toEqual(["A 1"]);
    });

    it("speichert, lädt und verwirft den Plan", () => {
        expect(ladePlan()).toBeNull();
        const plan = neuerPlan();
        plan.name = "Herbst";
        plan.teilnehmerText = "A 1\nB 2";
        expect(speicherePlan(plan)).toBe(true);
        const geladen = ladePlan();
        expect(geladen?.name).toBe("Herbst");
        expect(geladen?.gespeichertAm).not.toBe("");
        verwerfePlan();
        expect(ladePlan()).toBeNull();
    });

    it("verwirft beschädigte Daten ganz", () => {
        localStorage.setItem(PLAN_SCHLUESSEL, "{kaputt");
        expect(ladePlan()).toBeNull();
        expect(pruefePlanDaten(null)).toBeNull();
        expect(pruefePlanDaten({ ...neuerPlan(), version: 2 })).toBeNull();
        expect(pruefePlanDaten({ ...neuerPlan(), kreise: [{ id: "", rufgruppe: "x", leitung: "" }] })).toBeNull();
        expect(pruefePlanDaten({ ...neuerPlan(), einstellungen: { spielModus: "klassisch" } })).toBeNull();
        expect(pruefePlanDaten({ ...neuerPlan(), ergebnis: [{ kreisId: "k" }] })).toBeNull();
        expect(pruefePlanDaten(neuerPlan())).not.toBeNull();
    });

    it("meldet, wenn der Browser das Speichern verweigert", () => {
        delete (globalThis as { localStorage?: Storage }).localStorage;
        expect(speicherePlan(neuerPlan())).toBe(false);
        expect(ladePlan()).toBeNull();
        expect(() => verwerfePlan()).not.toThrow();
    });

    it("erkennt einen leeren Plan", () => {
        const plan = neuerPlan();
        expect(planHatInhalt(plan)).toBe(false);
        plan.kreise[0]!.rufgruppe = "RG-1";
        expect(planHatInhalt(plan)).toBe(true);
    });
});
