import { expect, test } from "@playwright/test";

/**
 * Großübung: mehrere Sprechfunkverkehrskreise in einer Maske planen, mischen
 * und je Kreis eine Übung erzeugen. Läuft im Mock-Modus ohne Firestore.
 */

const ORTE = ["Oldenburg", "Jever", "Leer", "Emden", "Aurich", "Norden"];
const TEILNEHMER = Array.from({ length: 18 }, (_, i) => `Heros ${ORTE[i % ORTE.length]} ${21 + Math.floor(i / ORTE.length)}/10`);

test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
        window.localStorage.setItem("useFirestoreEmulator", "1");
        if (!window.localStorage.getItem("e2eFirestoreSeed")) {
            window.localStorage.setItem("e2eFirestoreSeed", "{}");
        }
    });
});

test("@generator @routing Großübung: von der Startseite erreichbar", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("generator-grossuebung-link").click();
    await expect(page.getByTestId("route-grossuebung")).toBeVisible();
    await expect(page.getByTestId("route-generator")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Großübung planen" })).toBeVisible();
});

test("@generator Großübung: planen, mischen, über Reload behalten und generieren", async ({ page }) => {
    await page.goto("/#/grossuebung");
    await page.locator("#guName").fill("Herbstübung E2E");
    await page.locator("#guTeilnehmer").fill(TEILNEHMER.join("\n"));
    await page.locator("#guLeitungBasis").fill("Heros Wind");
    await page.locator("#guLeitungStart").fill("10");
    await page.locator("#guMaxGruppe").fill("6");
    for (let i = 0; i < 4; i++) {
        if (i > 0) {
            await page.getByTestId("gu-kreis-hinzu").click();
        }
        await page.locator("input[data-kreis-feld=\"rufgruppe\"]").nth(i).fill(`T_OL_GOLD-${i + 1}`);
    }
    await expect(page.locator("input[data-kreis-feld=\"leitung\"]").nth(2)).toHaveValue("Heros Wind 12");
    await expect(page.locator("#guZaehler")).toHaveText("18 Teilnehmer, höchstens 6 je Kreis: 3 Kreise nötig, 4 Rufgruppen eingetragen.");

    // Ohne Einteilung und Vorlage nennt die Maske, was fehlt.
    await page.getByTestId("gu-generieren").click();
    await expect(page.getByTestId("gu-fehler")).toContainText("noch nicht auf die Rufgruppen verteilt");
    await expect(page.getByTestId("gu-fehler")).toContainText("Funkspruch-Vorlage");

    await page.getByTestId("gu-mischen").click();
    const kreise = page.getByTestId("gu-kreis");
    await expect(kreise).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
        await expect(kreise.nth(i).locator("tbody tr")).toHaveCount(6);
    }
    await expect(page.locator("#guEinteilung")).toContainText("Nicht belegt: T_OL_GOLD-4");

    // Einen Teilnehmer von Hand umsetzen und festlegen.
    const erster = kreise.nth(0).locator("tbody tr").first();
    await erster.locator("select").selectOption({ label: "T_OL_GOLD-4" });
    await expect(page.getByTestId("gu-kreis")).toHaveCount(4);
    await page.getByTestId("gu-kreis").nth(3).locator("input[data-fixieren]").check();

    // Die Planung übersteht das Neuladen.
    await page.reload();
    await expect(page.locator("#guName")).toHaveValue("Herbstübung E2E");
    await expect(page.getByTestId("gu-kreis")).toHaveCount(4);
    await expect(page.getByTestId("gu-kreis").nth(3).locator("input[data-fixieren]")).toBeChecked();
    await expect(page.locator("#guSpeicherStand")).toContainText("In diesem Browser gespeichert");

    // Neu mischen lässt den festen Teilnehmer in seinem Kreis.
    await page.getByTestId("gu-mischen").click();
    await expect(page.getByTestId("gu-kreis").filter({ hasText: "T_OL_GOLD-4" }).locator("input[data-fixieren]:checked")).toHaveCount(1);

    await page.locator("#guVorlage-thwleer").check();
    await page.getByTestId("gu-generieren").click();
    const zeilen = page.getByTestId("gu-ergebnis-zeile");
    await expect(zeilen).toHaveCount(await page.getByTestId("gu-kreis").count());
    await expect(zeilen.first()).toContainText("Heros Wind 10");

    // Die erzeugte Übung lässt sich im Generator öffnen.
    const link = await zeilen.first().getByRole("link", { name: "Übung und Ausdrucke" }).getAttribute("href");
    await page.goto(link ?? "/");
    await page.reload();
    await expect(page.locator("#nameDerUebung")).toHaveValue(/^Herbstübung E2E – T_OL_GOLD-\d$/);
    await expect(page.locator("#leitung")).toHaveValue("Heros Wind 10");
});
