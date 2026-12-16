import { describe, expect, it, vi } from "vitest";
import { SOLL_SPALTE_KOPF, Teilnehmer, UEBERSICHT_ZEITEN_HINWEIS, UEBUNGSBEGINN_X_ZEILE } from "../../src/pdf/Teilnehmer";
import { FunkUebung } from "../../src/models/FunkUebung";

describe("pdf/Teilnehmer", () => {
    it("draws participant report with mocked jsPDF api", () => {
        const pdf = {
            internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
            setFont: vi.fn(() => pdf),
            setFontSize: vi.fn(() => pdf),
            text: vi.fn(() => pdf),
            line: vi.fn(() => pdf),
            setDrawColor: vi.fn(() => pdf),
            getTextWidth: vi.fn(() => 20),
            textWithLink: vi.fn(() => pdf),
            output: vi.fn(() => new Blob(["x"])),
            setPage: vi.fn(),
            addPage: vi.fn(),
            autoTable: vi.fn(function (this: unknown) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (pdf as any).lastAutoTable = { finalY: 100 };
                return this;
            }),
            lastAutoTable: { finalY: 80 },
            getNumberOfPages: vi.fn(() => 2)
        };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (pdf as any).getNumberOfPages = vi.fn(() => 2);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (pdf as any).setLineDash = vi.fn();

        const u = new FunkUebung("dev");
        u.teilnehmerListe = ["A", "B"];
        u.nachrichten = {
            A: [{ id: 1, empfaenger: ["B"], nachricht: "Hallo" }],
            B: []
        };
        const t = new Teilnehmer("A", u, pdf as never);
        t.draw();
        expect(pdf.autoTable).toHaveBeenCalled();
        expect(pdf.text).toHaveBeenCalled();
        // THW-Review 2026-10-05, analog-first P3-1: Die Fußzeile sagt, wohin
        // die auf Papier notierten Zeiten gehen.
        const fusszeilen = pdf.text.mock.calls.map((c: unknown[]) => c[0]).filter(Array.isArray) as string[][];
        expect(fusszeilen.some(z => z.includes(UEBERSICHT_ZEITEN_HINWEIS))).toBe(true);
        expect(UEBERSICHT_ZEITEN_HINWEIS).toMatch(/Übungsleitung/);
    });

    it("handles page 1 only and participant table gaps", () => {
        const pdf = {
            internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
            setFont: vi.fn(() => pdf),
            setFontSize: vi.fn(() => pdf),
            text: vi.fn(() => pdf),
            line: vi.fn(() => pdf),
            setDrawColor: vi.fn(() => pdf),
            getTextWidth: vi.fn(() => 20),
            textWithLink: vi.fn(() => pdf),
            output: vi.fn(() => new Blob(["x"])),
            setPage: vi.fn(),
            addPage: vi.fn(),
            autoTable: vi.fn(function (this: unknown) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (pdf as any).lastAutoTable = { finalY: 60 };
                return this;
            }),
            lastAutoTable: { finalY: 60 },
            getNumberOfPages: vi.fn(() => 1)
        };
        const u = new FunkUebung("dev");
        u.teilnehmerListe = ["A", "B", "C"];
        u.nachrichten = { A: [] };
        const t = new Teilnehmer("A", u, pdf as never);
        t.draw();
        expect(pdf.textWithLink).toHaveBeenCalled();
    });

    it("numbers only its own pages when appended to an existing document", () => {
        const pdf = {
            internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
            setFont: vi.fn(() => pdf),
            setFontSize: vi.fn(() => pdf),
            text: vi.fn(() => pdf),
            line: vi.fn(() => pdf),
            setDrawColor: vi.fn(() => pdf),
            getTextWidth: vi.fn(() => 20),
            textWithLink: vi.fn(() => pdf),
            output: vi.fn(() => new Blob(["x"])),
            setPage: vi.fn(),
            addPage: vi.fn(),
            autoTable: vi.fn(function (this: unknown) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (pdf as any).lastAutoTable = { finalY: 60 };
                return this;
            }),
            lastAutoTable: { finalY: 60 },
            getCurrentPageInfo: vi.fn(() => ({ pageNumber: 3 })),
            getNumberOfPages: vi.fn(() => 4)
        };

        const u = new FunkUebung("dev");
        u.teilnehmerListe = ["A", "B"];
        u.nachrichten = { A: [{ id: 1, empfaenger: ["B"], nachricht: "Hallo" }], B: [] };

        new Teilnehmer("A", u, pdf as never).draw();

        expect(pdf.setPage.mock.calls.map(call => call[0])).toEqual([3, 4]);
        const seitenTexte = (pdf.text as ReturnType<typeof vi.fn>).mock.calls
            .map(call => call[0])
            .filter((value): value is string => typeof value === "string" && value.startsWith("Seite "));
        expect(seitenTexte).toEqual(["Seite 1 von 2", "Seite 2 von 2"]);
    });

    it("normalizes escaped newline sequences in message text for table rendering", () => {
        const pdf = {
            internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
            setFont: vi.fn(() => pdf),
            setFontSize: vi.fn(() => pdf),
            text: vi.fn(() => pdf),
            line: vi.fn(() => pdf),
            setDrawColor: vi.fn(() => pdf),
            getTextWidth: vi.fn(() => 20),
            textWithLink: vi.fn(() => pdf),
            output: vi.fn(() => new Blob(["x"])),
            setPage: vi.fn(),
            addPage: vi.fn(),
            autoTable: vi.fn(function (this: unknown) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (pdf as any).lastAutoTable = { finalY: 60 };
                return this;
            }),
            lastAutoTable: { finalY: 60 },
            getNumberOfPages: vi.fn(() => 1)
        };
        const u = new FunkUebung("dev");
        u.teilnehmerListe = ["A", "B"];
        u.nachrichten = {
            A: [{ id: 1, empfaenger: ["B"], nachricht: "Erste Zeile\\nZweite Zeile" }],
            B: []
        };
        const t = new Teilnehmer("A", u, pdf as never);
        t.draw();

        const calls = (pdf.autoTable as ReturnType<typeof vi.fn>).mock.calls;
        const nachrichtenTableCall = calls[2]?.[0] as { body: Array<[number, string, string]> };
        expect(nachrichtenTableCall.body[0]?.[2]).toBe("Erste Zeile\nZweite Zeile");
    });

    it("zeigt im X-Zeit-Modus die Soll-Zeit je Nachricht und ein Feld für den Übungsbeginn", () => {
        const zeichne = (mitSlots: boolean) => {
            const calls: { head: string[][]; body: (string | number)[][] }[] = [];
            const pdf = {
                internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
                setFont: vi.fn(() => pdf),
                setFontSize: vi.fn(() => pdf),
                text: vi.fn(() => pdf),
                line: vi.fn(() => pdf),
                setDrawColor: vi.fn(() => pdf),
                getTextWidth: vi.fn(() => 20),
                textWithLink: vi.fn(() => pdf),
                setPage: vi.fn(),
                addPage: vi.fn(),
                autoTable: vi.fn((optionen: { head: string[][]; body: (string | number)[][] }) => {
                    calls.push(optionen);
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    (pdf as any).lastAutoTable = { finalY: 60 };
                }),
                lastAutoTable: { finalY: 60 },
                getNumberOfPages: vi.fn(() => 1)
            };
            const u = new FunkUebung("dev");
            u.teilnehmerListe = ["A", "B"];
            u.spielModus = mitSlots ? "xZeit" : "klassisch";
            u.nachrichten = {
                A: [
                    { id: 1, empfaenger: ["B"], nachricht: "Anmeldung", ...(mitSlots ? { xZeitSlot: 0 } : {}) },
                    { id: 2, empfaenger: ["B"], nachricht: "Lage", ...(mitSlots ? { xZeitSlot: 12 } : {}) }
                ],
                B: []
            };
            new Teilnehmer("A", u, pdf as never).draw();
            return { kopfdaten: calls[0]!, nachrichten: calls[2]! };
        };

        const xZeit = zeichne(true);
        expect(xZeit.kopfdaten.body).toContainEqual(UEBUNGSBEGINN_X_ZEILE);
        expect(xZeit.nachrichten.head[0]).toEqual(["Nr.", SOLL_SPALTE_KOPF, "Empfänger", "Nachrichtentext", "Abgesetzt (Uhrzeit)"]);
        expect(xZeit.nachrichten.body.map(z => z[1])).toEqual(["X+0", "X+12"]);

        // Ohne X-Zeit bleibt das Blatt wie bisher.
        const klassisch = zeichne(false);
        expect(klassisch.kopfdaten.body).not.toContainEqual(UEBUNGSBEGINN_X_ZEILE);
        expect(klassisch.nachrichten.head[0]).toEqual(["Nr.", "Empfänger", "Nachrichtentext", "Abgesetzt (Uhrzeit)"]);
    });

    it("zeigt im Rollenblatt einer Führungsstellen-Übung Zeit, Weg und erwartete Reaktion", () => {
        const calls: { head: unknown; body: unknown }[] = [];
        const pdf = {
            internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
            setFont: vi.fn(() => pdf),
            setFontSize: vi.fn(() => pdf),
            text: vi.fn(() => pdf),
            line: vi.fn(() => pdf),
            setDrawColor: vi.fn(() => pdf),
            getTextWidth: vi.fn(() => 20),
            textWithLink: vi.fn(() => pdf),
            output: vi.fn(() => new Blob(["x"])),
            setPage: vi.fn(),
            addPage: vi.fn(),
            autoTable: vi.fn(function (this: unknown, opts: { head: unknown; body: unknown }) {
                calls.push({ head: opts.head, body: opts.body });
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (pdf as any).lastAutoTable = { finalY: 100 };
                return this;
            }),
            lastAutoTable: { finalY: 80 },
            getNumberOfPages: vi.fn(() => 1)
        };
        const u = new FunkUebung("dev");
        u.teilnehmerListe = ["EL 10", "Kater"];
        u.fuehrungsstelle = { slug: "x", beuebteStelle: "EL 10", uebergeordnet: "Kater", unterstellt: [], beginn: "09:00" };
        u.nachrichten = {
            "EL 10": [],
            "Kater": [{ id: 1, empfaenger: ["EL 10"], nachricht: "Auftrag", xZeitSlot: 45, weg: "drucker", betreff: "Nr. 1", erwartung: "Weitergeben" }]
        };
        new Teilnehmer("Kater", u, pdf as never).draw();
        const tabelle = calls[calls.length - 1];
        expect(tabelle?.head).toEqual([["Nr.", "Zeit", "Weg", "Nachrichtentext", "Erwartete Reaktion", "Erledigt (Uhrzeit)"]]);
        expect(tabelle?.body).toEqual([[1, "+0:45 (09:45)", "Ausdruck", "Betreff: Nr. 1\nAuftrag", "Weitergeben", ""]]);
    });
});
