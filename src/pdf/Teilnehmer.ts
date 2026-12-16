/* eslint-disable @typescript-eslint/no-explicit-any */
import { BasePDFTeilnehmer } from "./BasePDFTeilnehmer";
import { formatNatoDate } from "../utils/date";
import { Nachricht } from "../types/Nachricht";
import { nachrichtenArtLabel } from "../utils/nachrichtenArt";
import { formatFuehrungsstellenZeit, uebermittlungsWegLabel } from "../utils/fuehrungsstelle";
import { formatSollZeit } from "../utils/xzeit";
import { appBasisUrl, teilnehmerCodeVon, teilnehmerZugangsUrl, uebungCodeVon, zeichneQrCode } from "./zugang";

/** Kantenlänge des Zugangs-QR-Codes oben rechts (mm). */
const QR_KANTE = 24;
/** Fußzeile der Übersicht: was mit den auf Papier notierten Zeiten geschieht. */
export const UEBERSICHT_ZEITEN_HINWEIS =
    "Notierte Uhrzeiten gibst du nach der Übung der Übungsleitung; sie trägt sie in der App nach.";

/** Kopfzeile, in die der Teilnehmer den angesagten Übungsbeginn einträgt (X-Zeit-Modus). */
export const UEBUNGSBEGINN_X_ZEILE = ["Übungsbeginn X", "____ : ____ Uhr"];
/** Spaltenkopf der Soll-Zeit im X-Zeit-Modus. */
export const SOLL_SPALTE_KOPF = "Soll (Min. nach X)";

/** Breite der Soll-Zeit-Spalte (mm). */
const SOLL_BREITE = 20;
/** Breite der leeren Spalte zum Abhaken mit Uhrzeit (mm). */
const ABHAK_BREITE = 24;

export class Teilnehmer extends BasePDFTeilnehmer {
    private readonly pageMarginTop = 25;
    private readonly pageMarginBottom = 25;
    private readonly pageMarginLeft = 10;
    private readonly pageMarginRight = 10;
    private readonly secondPageTableTopMargin = this.pageMarginTop + 5;

    private get contentWidth(): number {
        return this.pdfWidth - this.pageMarginLeft - this.pageMarginRight;
    }

    draw(): void {
        const generierungszeit = formatNatoDate(this.funkUebung.createDate, true);
        const nachrichten = this.funkUebung.nachrichten[this.teilnehmer] || [];
        const startPage = this.getCurrentPageNumber();
        let y = this.pageMarginTop;

        this.pdf.setFont("helvetica", "bold");
        this.pdf.setFontSize(16);
        this.pdf.text(`${this.funkUebung.name}`, this.pdfWidth / 2, y, { align: "center" });
        y = y + 5;

        this.pdf.setFontSize(14);
        this.pdf.text(`${this.teilnehmer}`, this.pdfWidth / 2, y, { align: "center" });
        y = y + 5;

        const zugang = this.zugangsdaten();
        if (zugang) {
            this.drawZugangsQrCode(zugang.url);
        }

        const kopfdatenWidth = this.contentWidth * 0.35;
        const kopfdaten: string[][] = [
            ["Datum", formatNatoDate(this.funkUebung.datum, false)],
            ["Rufgruppe", this.funkUebung.rufgruppe],
            ["Betriebsleitung", this.funkUebung.leitung]
        ];
        // X-Zeit-Modus: Die Soll-Zeiten in der Tabelle zählen ab dem Beginn,
        // den die Übungsleitung ansagt; hier wird er eingetragen.
        if (this.zeigeSollZeit(nachrichten)) {
            kopfdaten.push([...UEBUNGSBEGINN_X_ZEILE]);
        }
        const ersteCodeZeile = kopfdaten.length;
        if (zugang) {
            // Groß und abschreibbar: mit diesen Codes kommt man ohne Link in die
            // eigene Teilnehmeransicht (App → „Teilnehmer“).
            kopfdaten.push(["Übungscode", zugang.uebungCode], ["Teilnehmercode", zugang.teilnehmerCode]);
        }
        (this.pdf as any).autoTable({
            head: [["Beschreibung", "Wert"]],
            body: kopfdaten,
            startY: y,
            margin: { left: this.pageMarginLeft },
            tableWidth: kopfdatenWidth,
            theme: "grid",
            styles: { fontSize: 10, cellPadding: 3, lineWidth: 0.1, lineColor: [0, 0, 0] },
            headStyles: { fillColor: [200, 200, 200] },
            didParseCell: (data: any) => {
                if (data.section === "body" && data.row.index >= ersteCodeZeile && data.column.index === 1) {
                    data.cell.styles.fontStyle = "bold";
                    data.cell.styles.fontSize = 12;
                }
            }
        });
        const kopfdatenEnde = (this.pdf as any).lastAutoTable?.finalY ?? y;

        this.drawTeilnehmerTable(y);
        // Beide Kopftabellen stehen nebeneinander; die längere bestimmt den Start.
        y = Math.max((this.pdf as any).lastAutoTable.finalY + 10, kopfdatenEnde + 10, 75);
        this.drawNachrichtenTable(nachrichten, y);
        this.drawPageHeadersAndFooters(generierungszeit, startPage);
    }

    /**
     * Seite, auf der die Übersicht dieses Teilnehmers beginnt.
     * Wird die Übersicht an ein bestehendes Dokument angehängt, ist das nicht Seite 1.
     */
    private getCurrentPageNumber(): number {
        const pdf = this.pdf as any;
        const pageNumber = pdf.getCurrentPageInfo?.()?.pageNumber;
        return typeof pageNumber === "number" ? pageNumber : pdf.getNumberOfPages();
    }

    private drawTeilnehmerTable(startY: number): void {
        const teilnehmerWidth = this.contentWidth * 0.60;

        (this.pdf as any).autoTable({
            head: [["Teilnehmer", ""]],
            body: this.buildTeilnehmerTableBody(),
            startY,
            margin: { left: this.pdfWidth - this.pageMarginLeft - teilnehmerWidth },
            tableWidth: teilnehmerWidth,
            theme: "grid",
            styles: { fontSize: 10, cellPadding: 3, lineWidth: 0.1, lineColor: [0, 0, 0] },
            headStyles: { fillColor: [200, 200, 200] }
        });
    }

    private buildTeilnehmerTableBody(): string[][] {
        const teilnehmerColumns = 2;
        const teilnehmerRows = Math.ceil(this.funkUebung.teilnehmerListe.length / teilnehmerColumns);
        const table: string[][] = [];
        for (let rowIndex = 0; rowIndex < teilnehmerRows; rowIndex++) {
            table.push(this.buildTeilnehmerTableRow(rowIndex, teilnehmerRows, teilnehmerColumns));
        }
        return table;
    }

    private buildTeilnehmerTableRow(rowIndex: number, teilnehmerRows: number, teilnehmerColumns: number): string[] {
        const row: string[] = [];
        for (let column = 0; column < teilnehmerColumns; column++) {
            const index = rowIndex + column * teilnehmerRows;
            row.push(this.resolveTeilnehmerDisplay(index));
        }
        return row;
    }

    private resolveTeilnehmerDisplay(index: number): string {
        if (index >= this.funkUebung.teilnehmerListe.length) {
            return "";
        }
        const rufname = this.funkUebung.teilnehmerListe[index];
        if (!rufname) {
            return "";
        }
        const stellen = this.funkUebung.teilnehmerStellen;
        if (stellen && stellen[rufname]) {
            return `${stellen[rufname]}\n${rufname}`;
        }
        return rufname;
    }

    private drawNachrichtenTable(nachrichten: Nachricht[], startY: number): void {
        if (this.funkUebung.fuehrungsstelle) {
            this.drawFuehrungsstellenTable(nachrichten, startY);
            return;
        }
        // Die Spalte entfällt bei Übungen ohne gekennzeichnete Übermittlungsart,
        // damit dort die volle Breite für den Nachrichtentext bleibt.
        const zeigeArt = nachrichten.some((n: Nachricht) => !!n.art);
        // Im X-Zeit-Modus hat jede Nachricht eine Minute nach Übungsbeginn. Ohne
        // sie zeigt das Blatt nur die eigene Reihenfolge, nicht die Verzahnung
        // mit den anderen Teilnehmern.
        const zeigeSoll = this.zeigeSollZeit(nachrichten);
        const artWidth = zeigeArt ? 22 : 0;
        const sollWidth = zeigeSoll ? SOLL_BREITE : 0;
        const empfaengerWidth = this.contentWidth * 0.20;
        const lfdnrWidth = 12;
        const textWidth = this.contentWidth - lfdnrWidth - sollWidth - artWidth - empfaengerWidth - ABHAK_BREITE;
        const spalten: { kopf: string; breite: number; wert: (n: Nachricht) => string | number }[] = [
            { kopf: "Nr.", breite: lfdnrWidth, wert: n => n.id },
            ...(zeigeSoll
                ? [{
                    kopf: SOLL_SPALTE_KOPF,
                    breite: sollWidth,
                    wert: (n: Nachricht) => (n.xZeitSlot !== undefined ? formatSollZeit(n.xZeitSlot) : "")
                }]
                : []),
            { kopf: "Empfänger", breite: empfaengerWidth, wert: n => n.empfaenger.join("\n") },
            { kopf: "Nachrichtentext", breite: textWidth, wert: n => String(n.nachricht ?? "").replace(/\\n/g, "\n") },
            ...(zeigeArt ? [{ kopf: "Art", breite: artWidth, wert: (n: Nachricht) => nachrichtenArtLabel(n.art) }] : []),
            // Leere letzte Spalte: auf Papier abhaken und Uhrzeit notieren, so lässt
            // sich der Stand später 1:1 in die App übernehmen (analog-first P2-3).
            { kopf: "Abgesetzt (Uhrzeit)", breite: ABHAK_BREITE, wert: () => "" }
        ];

        (this.pdf as any).autoTable({
            head: [spalten.map(s => s.kopf)],
            body: nachrichten.map((n: Nachricht) => spalten.map(s => s.wert(n))),
            startY,
            theme: "grid",
            margin: {
                left: this.pageMarginLeft,
                top: this.secondPageTableTopMargin,
                bottom: this.pageMarginBottom
            },
            tableWidth: this.contentWidth,
            columnStyles: Object.fromEntries(spalten.map((s, index) => [index, { cellWidth: s.breite }])),
            styles: { fontSize: 10, cellPadding: 1.5, lineWidth: 0.1, lineColor: [0, 0, 0], overflow: "linebreak" },
            headStyles: { fillColor: [200, 200, 200] }
        });
    }

    /** X-Zeit-Modus ohne Führungsstelle: die Nachrichten tragen eine Soll-Minute. */
    private zeigeSollZeit(nachrichten: Nachricht[]): boolean {
        return !this.funkUebung.fuehrungsstelle && nachrichten.some(n => n.xZeitSlot !== undefined);
    }

    /**
     * Rollenblatt einer Führungsstellen-Übung: Wer einen Abschnitt oder den
     * Stab spielt, braucht neben dem Text die Minute ab Übungsbeginn, den Weg
     * und die Reaktion, die von der beübten Stelle erwartet wird. Für die
     * eingespielte Führung ist es die Liste ihrer Ausgänge, mit Empfängern.
     */
    private drawFuehrungsstellenTable(nachrichten: Nachricht[], startY: number): void {
        const beginn = this.funkUebung.fuehrungsstelle?.beginn;
        // Abschnitte und Stab senden nur an die beübte Stelle; erst die
        // Ausgänge der eingespielten Führung haben wechselnde Empfänger.
        const beuebteStelle = this.funkUebung.fuehrungsstelle?.beuebteStelle;
        const zeigeEmpfaenger = nachrichten.some(n => n.empfaenger.some(e => e !== beuebteStelle));
        const zeitWidth = 24;
        const wegWidth = 20;
        const lfdnrWidth = 12;
        const erledigtWidth = 18;
        const empfaengerWidth = zeigeEmpfaenger ? this.contentWidth * 0.16 : 0;
        const rest = this.contentWidth - lfdnrWidth - zeitWidth - wegWidth - empfaengerWidth - erledigtWidth;
        const textWidth = rest * 0.6;
        const erwartungWidth = rest - textWidth;
        const spalten = zeigeEmpfaenger
            ? [lfdnrWidth, zeitWidth, empfaengerWidth, wegWidth, textWidth, erwartungWidth, erledigtWidth]
            : [lfdnrWidth, zeitWidth, wegWidth, textWidth, erwartungWidth, erledigtWidth];

        (this.pdf as any).autoTable({
            head: [zeigeEmpfaenger
                ? ["Nr.", "Zeit", "Empfänger", "Weg", "Nachrichtentext", "Erwartete Reaktion", "Erledigt (Uhrzeit)"]
                : ["Nr.", "Zeit", "Weg", "Nachrichtentext", "Erwartete Reaktion", "Erledigt (Uhrzeit)"]],
            body: nachrichten.map((n: Nachricht) => [
                n.id,
                formatFuehrungsstellenZeit(n.xZeitSlot ?? 0, beginn),
                ...(zeigeEmpfaenger ? [n.empfaenger.join("\n")] : []),
                uebermittlungsWegLabel(n.weg),
                (n.betreff ? `Betreff: ${n.betreff}\n` : "") + String(n.nachricht ?? "").replace(/\\n/g, "\n"),
                n.erwartung ?? "",
                ""
            ]),
            startY,
            theme: "grid",
            margin: {
                left: this.pageMarginLeft,
                top: this.secondPageTableTopMargin,
                bottom: this.pageMarginBottom
            },
            tableWidth: this.contentWidth,
            columnStyles: Object.fromEntries(spalten.map((breite, index) => [index, { cellWidth: breite }])),
            styles: { fontSize: 9, cellPadding: 1.5, lineWidth: 0.1, lineColor: [0, 0, 0], overflow: "linebreak", valign: "top" },
            headStyles: { fillColor: [200, 200, 200] }
        });
    }

    /**
     * Übungs- und Teilnehmercode samt Kurzlink, wenn die Übung sie kennt.
     * Die beübte Stelle einer Führungsstellen-Übung bekommt bewusst keinen Zugang.
     */
    private zugangsdaten(): { uebungCode: string; teilnehmerCode: string; url: string } | null {
        if (this.funkUebung.fuehrungsstelle?.beuebteStelle === this.teilnehmer) {
            return null;
        }
        const uebungCode = uebungCodeVon(this.funkUebung);
        const teilnehmerCode = teilnehmerCodeVon(this.funkUebung, this.teilnehmer);
        if (!uebungCode || !teilnehmerCode) {
            return null;
        }
        return { uebungCode, teilnehmerCode, url: teilnehmerZugangsUrl(appBasisUrl(), uebungCode, teilnehmerCode) };
    }

    /** QR-Code auf den Teilnehmer-Link oben rechts auf der ersten Seite. */
    private drawZugangsQrCode(url: string): void {
        const x = this.pdfWidth - this.pageMarginRight - QR_KANTE;
        const y = 3;
        zeichneQrCode(this.pdf, url, x, y, QR_KANTE);
        this.pdf.setFont("helvetica", "normal");
        this.pdf.setFontSize(7);
        this.pdf.text("Zugang", x - 2, y + 9, { align: "right" });
        this.pdf.text("Teilnehmeransicht", x - 2, y + 12.5, { align: "right" });
        this.pdf.setFont("helvetica", "bold");
    }

    private drawPageHeadersAndFooters(generierungszeit: string, startPage: number): void {
        const lastPage = (this.pdf as any).getNumberOfPages();
        const seitenGesamt = lastPage - startPage + 1;
        for (let pageNumber = startPage; pageNumber <= lastPage; pageNumber++) {
            this.pdf.setPage(pageNumber);
            const seiteImAbschnitt = pageNumber - startPage + 1;

            if (seiteImAbschnitt > 1) {
                this.pdf.setFont("helvetica", "normal");
                this.pdf.setFontSize(10);
                this.pdf.text(`Eigener Funkrufname: ${this.teilnehmer}`, this.pageMarginLeft, 20);
                const rightText = this.funkUebung.name + " - " + formatNatoDate(this.funkUebung.datum, false);
                const nameWidth = this.pdf.getTextWidth(rightText);
                this.pdf.text(rightText, this.pdfWidth - this.pageMarginLeft - nameWidth, 20);
                this.pdf.setDrawColor(0);
                this.pdf.line(this.pageMarginLeft, 22, this.pdfWidth - this.pageMarginRight, 22);
            }

            this.pdf.setFont("helvetica", "normal");
            this.pdf.setFontSize(8);
            // Wohin die notierten Zeiten gehen, steht dabei: sonst notiert man
            // sie umsonst (THW-Review 2026-10-05, analog-first P3-1).
            this.pdf.text(
                [
                    "Wörter in GROSSBUCHSTABEN müssen buchstabiert werden. "
                    + "Abgesetzte Nachrichten abhaken und Uhrzeit notieren – so geht auch ohne Netz nichts verloren.",
                    UEBERSICHT_ZEITEN_HINWEIS
                ],
                this.pageMarginLeft,
                this.pdfHeight - 23
            );
            this.pdf.setDrawColor(0);
            this.pdf.line(this.pageMarginLeft, this.pdfHeight - 15, this.pdfWidth - this.pageMarginRight, this.pdfHeight - 15);

            this.pdf.setFontSize(10);
            const pageNumberText = `Seite ${seiteImAbschnitt} von ${seitenGesamt}`;
            const pageNumberWidth = this.pdf.getTextWidth(pageNumberText);
            this.pdf.text(pageNumberText, this.pdfWidth - this.pageMarginLeft - pageNumberWidth, this.pdfHeight - 10);

            this.pdf.setFontSize(6);
            const leftText = `© Johannes Rudolph | Version ${this.funkUebung.buildVersion} | Übung ID: ${this.funkUebung.id} | Generiert: ${generierungszeit} | Generator: https://sprechfunk-uebung.de/`;
            this.pdf.textWithLink(leftText, this.pageMarginLeft, this.pdfHeight - 10, { url: "https://sprechfunk-uebung.de//" });
        }
    }

}
