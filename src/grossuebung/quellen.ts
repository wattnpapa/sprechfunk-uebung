import { parseSzenario } from "../services/SzenarioService";
import { FUNKSPRUCH_VORLAGEN } from "../data/funkspruchVorlagen";
import { SZENARIEN } from "../data/szenarien";
import { normalizeFunksprueche } from "../generator/controllerHilfen";
import type { Szenario } from "../types/Szenario";
import type { GrossuebungPlan } from "./GrossuebungPlan";
import type { Spruchquelle } from "./erzeugung";

/**
 * Lädt, was allen Kreisen einer Großübung gemeinsam ist: den Spruch-Pool aus
 * den gewählten Vorlagen oder das Szenario. Beides liegt wie im Generator als
 * Datei unter assets/ und wird erst bei Bedarf geholt.
 */

/** Build-Kennung wie im Generator; lokal und ohne build.json bleibt es bei "dev". */
export async function ladeBuildInfo(): Promise<string> {
    const hostname = typeof window !== "undefined" ? window.location?.hostname : undefined;
    if (!hostname || ["localhost", "127.0.0.1", "0.0.0.0"].includes(hostname)) {
        return "dev";
    }
    try {
        const data = await (await fetch("build.json")).json();
        return `${data.buildDate}-${data.runNumber}-${data.commit}`;
    } catch {
        return "dev";
    }
}

export class Quellenlader {
    private readonly szenarien = new Map<string, Szenario>();

    public async ladeSzenario(slug: string): Promise<Szenario> {
        const vorhanden = this.szenarien.get(slug);
        if (vorhanden) {
            return vorhanden;
        }
        const eintrag = SZENARIEN[slug];
        if (!eintrag) {
            throw new Error(`Unbekanntes Szenario: ${slug}`);
        }
        const antwort = await fetch(eintrag.filename);
        if (!antwort.ok) {
            throw new Error(`Szenario ${slug} nicht ladbar (HTTP ${antwort.status})`);
        }
        const szenario = parseSzenario(slug, await antwort.json());
        this.szenarien.set(slug, szenario);
        return szenario;
    }

    public async ladeFunksprueche(vorlagen: readonly string[]): Promise<string[]> {
        const texte = await Promise.all(vorlagen.map(async schluessel => {
            const vorlage = FUNKSPRUCH_VORLAGEN[schluessel];
            if (!vorlage) {
                throw new Error(`Vorlage nicht gefunden: ${schluessel}`);
            }
            const antwort = await fetch(vorlage.filename);
            if (!antwort.ok) {
                throw new Error(`Vorlage ${schluessel} nicht ladbar (HTTP ${antwort.status})`);
            }
            return antwort.text();
        }));
        return normalizeFunksprueche(texte.flatMap(t => t.split("\n")));
    }

    public async ladeQuelle(plan: GrossuebungPlan): Promise<Spruchquelle> {
        if (plan.quelle === "szenario") {
            return { funksprueche: [], szenario: await this.ladeSzenario(plan.szenarioSlug) };
        }
        return { funksprueche: await this.ladeFunksprueche(plan.vorlagen) };
    }
}
