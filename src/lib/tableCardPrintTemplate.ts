export interface PrintableTableCardItem {
  tableNumber: number;
  tableCode: string;
  displayLabel: string;
  hallZone: string;
  qrPayload: string;
  qrToken: string;
  boardCapacity?: number;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildPrintableTableQrHtml(opts: {
  tournamentTitle: string;
  seasonLabel?: string;
  venue: string;
  cards: PrintableTableCardItem[];
  paperSize: 'a4' | 'a5';
}): string {
  const { tournamentTitle, seasonLabel, venue, cards, paperSize } = opts;
  const pageSizeCss = paperSize === 'a5' ? '@page { size: A5 portrait; margin: 10mm; }' : '@page { size: A4 portrait; margin: 10mm; }';
  const gridClass = paperSize === 'a5' ? 'cards-single' : 'cards-grid';

  const cardsHtml = cards
    .map((card) => {
      const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&ecc=M&margin=2&data=${encodeURIComponent(card.qrPayload)}`;
      return `
        <article class="ckc-table-card">
          <div class="card-header">
            <div class="brand-lockup">
              <div class="knight-mark">♞</div>
              <div>
                <p class="club-kicker">CHESS KNIGHT CLUB</p>
                <h2 class="tour-title">${esc(tournamentTitle)}${seasonLabel ? ` • ${esc(seasonLabel)}` : ''}</h2>
              </div>
            </div>
            <span class="perm-badge">ALL-ROUND TABLE PASS</span>
          </div>
          <div class="card-body">
            <div class="table-identity">
              <span class="zone-pill">${esc(card.hallZone)}</span>
              <h1 class="table-code">${esc(card.tableCode)}</h1>
              <p class="venue-line">${esc(venue)}</p>
              <p class="hint-line">Permanent table identifier • Valid across all Swiss/Round-Robin rounds</p>
            </div>
            <div class="qr-box">
              <img src="${qrImg}" alt="${esc(card.tableCode)} QR" class="qr-img" />
              <p class="token-ref">${esc(card.qrToken)}</p>
            </div>
          </div>
          <div class="card-footer">
            <span>STAFF SCAN: Verify White/Black Seating • Check Attendance • Submit Official Result</span>
            <span class="ref-code">${esc(card.qrPayload)}</span>
          </div>
        </article>
      `;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>CKC Table QR Cards — ${esc(tournamentTitle)}</title>
  <style>
    ${pageSizeCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Georgia, 'Times New Roman', serif;
      background: #ffffff;
      color: #171717;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #171717;
      color: #F5EFE3;
      padding: 12px 20px;
      font-family: system-ui, sans-serif;
      font-size: 13px;
    }
    .print-btn {
      background: #C8A45D;
      color: #171717;
      border: none;
      border-radius: 999px;
      padding: 8px 18px;
      font-weight: 800;
      cursor: pointer;
    }
    @media print {
      .toolbar { display: none !important; }
      body { background: #ffffff; }
    }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10mm;
      padding: 6mm;
    }
    .cards-single {
      display: flex;
      flex-direction: column;
      gap: 10mm;
      padding: 4mm;
    }
    .ckc-table-card {
      background: #F5EFE3;
      border: 2.5px solid #C8A45D;
      border-radius: 14px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 2px 10px rgba(0,0,0,0.08);
    }
    .cards-single .ckc-table-card {
      min-height: 175mm;
      page-break-after: always;
    }
    .card-header {
      background: #722F37;
      color: #FFFFFF;
      padding: 12px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #C8A45D;
      gap: 10px;
    }
    .brand-lockup {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .knight-mark {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: #171717;
      border: 1.5px solid #C8A45D;
      color: #C8A45D;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      flex-shrink: 0;
    }
    .club-kicker {
      font-family: system-ui, sans-serif;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: #C8A45D;
    }
    .tour-title {
      font-size: 13px;
      font-weight: 700;
      color: #FFFFFF;
      margin-top: 2px;
    }
    .perm-badge {
      font-family: system-ui, sans-serif;
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      background: #171717;
      color: #C8A45D;
      border: 1px solid #C8A45D;
      padding: 4px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .card-body {
      padding: 18px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .cards-single .card-body {
      flex-direction: column;
      text-align: center;
      padding: 26px 20px;
    }
    .table-identity { flex: 1; }
    .zone-pill {
      display: inline-block;
      font-family: system-ui, sans-serif;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #722F37;
      border: 1px solid #C8A45D;
      background: #FFFFFF;
      padding: 3px 10px;
      border-radius: 999px;
    }
    .table-code {
      font-size: 38px;
      font-weight: 800;
      color: #171717;
      letter-spacing: -0.02em;
      margin-top: 8px;
    }
    .cards-single .table-code { font-size: 52px; }
    .venue-line {
      font-family: system-ui, sans-serif;
      font-size: 12px;
      font-weight: 600;
      color: #3f3f46;
      margin-top: 4px;
    }
    .hint-line {
      font-family: system-ui, sans-serif;
      font-size: 10px;
      color: #52525b;
      margin-top: 8px;
    }
    .qr-box {
      background: #FFFFFF;
      border: 2px solid #C8A45D;
      border-radius: 12px;
      padding: 8px;
      text-align: center;
      flex-shrink: 0;
    }
    .qr-img {
      width: 112px;
      height: 112px;
      display: block;
    }
    .cards-single .qr-img {
      width: 210px;
      height: 210px;
    }
    .token-ref {
      font-family: monospace;
      font-size: 9px;
      color: #171717;
      margin-top: 4px;
      font-weight: 700;
    }
    .card-footer {
      background: #171717;
      color: #F5EFE3;
      padding: 8px 14px;
      font-family: system-ui, sans-serif;
      font-size: 9px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .ref-code {
      font-family: monospace;
      color: #C8A45D;
      font-size: 8px;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Chess Knight Club • ${esc(cards.length)} Printable ${paperSize.toUpperCase()} Table QR Card(s)</span>
    <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <main class="${gridClass}">
    ${cardsHtml}
  </main>
</body>
</html>`;
}
