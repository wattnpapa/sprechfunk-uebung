import type { GrossuebungPlan } from "./GrossuebungPlan";
import { bereinigeEinteilung, leitungsVorschlag } from "./verteilung";

/**
 * Überträgt einzelne Eingaben der Maske in den Plan. Ohne DOM, damit die
 * Regeln (welches Feld ist Zahl, wann zählt eine Übungsleitung als eigener
 * Eintrag) testbar bleiben.
 */

const TEXT_FELDER = ["name", "datum", "teilnehmerText", "leitungBasis", "szenarioSlug"] as const;
const ZAHL_FELDER = ["leitungStart", "maxGruppengroesse"] as const;

const istEnthalten = <T extends string>(liste: readonly T[], wert: string): wert is T =>
    (liste as readonly string[]).includes(wert);

/** Zahl aus einem Zahlenfeld; ein leeres Feld ist keine 0, sondern ungültig. */
export function zahlAusFeld(wert: string): number {
    return wert.trim() === "" ? Number.NaN : Number(wert);
}

/** Setzt ein Feld des Plans; `false`, wenn es das Feld nicht gibt. */
export function setzeFeld(plan: GrossuebungPlan, feld: string, wert: string): boolean {
    if (istEnthalten(ZAHL_FELDER, feld)) {
        plan[feld] = zahlAusFeld(wert);
    } else if (istEnthalten(TEXT_FELDER, feld)) {
        plan[feld] = wert;
    } else {
        return false;
    }
    if (feld === "teilnehmerText") {
        bereinigeEinteilung(plan);
    }
    return true;
}

/** Rufgruppe oder Übungsleitung eines Kreises. */
export function setzeKreisFeld(plan: GrossuebungPlan, kreisId: string, eingabe: { feld: string; wert: string }): boolean {
    const kreis = plan.kreise.find(k => k.id === kreisId);
    if (!kreis) {
        return false;
    }
    if (eingabe.feld === "rufgruppe") {
        kreis.rufgruppe = eingabe.wert;
        return true;
    }
    const name = eingabe.wert.replace(/\s+/g, " ").trim();
    // Der Vorschlag selbst ist kein eigener Eintrag: Er soll weiter mitzählen,
    // wenn sich Name oder Startnummer ändern.
    kreis.leitung = name === leitungsVorschlag(plan, plan.kreise.indexOf(kreis)) ? "" : name;
    return true;
}

/** Setzt eine Einstellung, wenn es sie gibt und der Typ passt. */
export function setzeEinstellung(plan: GrossuebungPlan, feld: string, wert: number | boolean | string): boolean {
    const einstellungen = plan.einstellungen as unknown as Record<string, number | boolean | string>;
    if (!(feld in einstellungen) || typeof einstellungen[feld] !== typeof wert) {
        return false;
    }
    einstellungen[feld] = wert;
    return true;
}
