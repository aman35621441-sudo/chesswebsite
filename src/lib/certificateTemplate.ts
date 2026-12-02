export type CertificateVariant =
  | 'participation'
  | 'achievement'
  | 'winner'
  | 'appreciation'
  | 'merit';

export interface OfficialCertificateData {
  certificateCode: string;
  playerName: string;
  ckcPlayerId?: string | null;
  tournamentTitle: string;
  categoryName?: string | null;
  tournamentDate?: string | null;
  tournamentLevel?: string | null;
  rankPosition?: number | null;
  awardTitle?: string | null;
  scorePoints?: string | null;
  cashPrizeInr?: number | null;
  issueDate?: string | null;
  variant?: CertificateVariant;
  leftSignatoryName?: string | null;
  leftSignatoryTitle?: string | null;
  rightSignatoryName?: string | null;
  rightSignatoryTitle?: string | null;
  affiliationName?: string | null;
  affiliationLogoUrl?: string | null;
  origin?: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatOrdinalRank(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th Position`;
  switch (rank % 10) {
    case 1:
      return `${rank}st Position`;
    case 2:
      return `${rank}nd Position`;
    case 3:
      return `${rank}rd Position`;
    default:
      return `${rank}th Position`;
  }
}

function resolveVariant(data: OfficialCertificateData): CertificateVariant {
  if (data.variant) return data.variant;
  if (data.rankPosition && data.rankPosition >= 1 && data.rankPosition <= 3) return 'winner';
  if (data.rankPosition && data.rankPosition > 3) return 'achievement';
  return 'participation';
}

function headingForVariant(variant: CertificateVariant): { main: string; sub: string } {
  switch (variant) {
    case 'participation':
      return { main: 'CERTIFICATE', sub: 'OF PARTICIPATION' };
    case 'winner':
      return { main: 'CERTIFICATE', sub: 'OF EXCELLENCE' };
    case 'appreciation':
      return { main: 'CERTIFICATE', sub: 'OF APPRECIATION' };
    case 'merit':
      return { main: 'CERTIFICATE', sub: 'OF MERIT' };
    case 'achievement':
    default:
      return { main: 'CERTIFICATE', sub: 'OF ACHIEVEMENT' };
  }
}

function laurelSvg(side: 'left' | 'right', color = '#C8A45D'): string {
  const transform = side === 'right' ? 'transform="scale(-1, 1) translate(-64, 0)"' : '';
  return `<svg width="54" height="74" viewBox="0 0 64 88" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g ${transform}>
      <path d="M46 80C26 66 17 44 20 12" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="14" cy="20" rx="8" ry="3.8" transform="rotate(-24 14 20)" fill="${color}"/>
      <ellipse cx="26" cy="14" rx="7.5" ry="3.5" transform="rotate(28 26 14)" fill="${color}"/>
      <ellipse cx="11" cy="34" rx="8.5" ry="4" transform="rotate(-18 11 34)" fill="${color}"/>
      <ellipse cx="25" cy="28" rx="8" ry="3.6" transform="rotate(24 25 28)" fill="${color}"/>
      <ellipse cx="12" cy="48" rx="9" ry="4.2" transform="rotate(-10 12 48)" fill="${color}"/>
      <ellipse cx="26" cy="43" rx="8" ry="3.8" transform="rotate(20 26 43)" fill="${color}"/>
      <ellipse cx="17" cy="62" rx="9" ry="4.2" transform="rotate(4 17 62)" fill="${color}"/>
      <ellipse cx="30" cy="57" rx="8" ry="3.8" transform="rotate(18 30 57)" fill="${color}"/>
      <ellipse cx="28" cy="73" rx="8.5" ry="3.8" transform="rotate(14 28 73)" fill="${color}"/>
    </g>
  </svg>`;
}

function knightWatermarkSvg(): string {
  return `<svg viewBox="0 0 120 140" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M84 118H28L33 106H80L84 118ZM77 102H36C38 86 48 73 53 64C45 64 36 66 29 70C24 63 25 53 31 46L44 33L41 21L53 26C57 20 63 17 70 17C79 25 86 38 87 55C88 74 82 90 77 102Z" fill="#C8A45D"/>
  </svg>`;
}

export function buildOfficialCertificateHtml(data: OfficialCertificateData): string {
  const origin = (data.origin || 'https://www.chessknightclub.in').replace(/\/+$/, '');
  const logoUrl = `${origin}/images/ckc-logo.jpg`;
  const verifyPath = `/api/tournaments/certificates/verify/${encodeURIComponent(data.certificateCode)}`;
  const verifyUrl = `${origin}${verifyPath}`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&ecc=M&margin=2&data=${encodeURIComponent(verifyUrl)}`;

  const variant = resolveVariant(data);
  const heading = headingForVariant(variant);
  const isLongName = data.playerName.trim().length > 24;
  const isVeryLongName = data.playerName.trim().length > 34;
  const nameFontSize = isVeryLongName ? '32px' : isLongName ? '38px' : '46px';

  const plaqueBg =
    variant === 'appreciation'
      ? 'linear-gradient(135deg, #171717 0%, #27272a 55%, #171717 100%)'
      : variant === 'participation'
        ? 'linear-gradient(135deg, #F5EFE3 0%, #EFE3CC 100%)'
        : 'linear-gradient(135deg, #5A1F26 0%, #722F37 52%, #4D1A20 100%)';
  const plaqueTextColor = variant === 'participation' ? '#171717' : '#F5EFE3';
  const plaqueMainColor = variant === 'participation' ? '#722F37' : '#E7C983';

  const rankText = data.rankPosition ? formatOrdinalRank(data.rankPosition) : '';
  const categoryLabel = data.categoryName ? `${data.categoryName} Category` : '';

  const descriptionHtml =
    variant === 'participation'
      ? `For successfully participating in <strong>${escapeHtml(data.tournamentTitle)}</strong>${categoryLabel ? ` (${escapeHtml(categoryLabel)})` : ''}, organised by Chess Knight Club, and demonstrating dedication, sportsmanship, and enthusiasm towards the game of chess.`
      : `In recognition of securing <strong>${escapeHtml(rankText || data.awardTitle || 'Official Distinction')}</strong>${categoryLabel ? ` in the <strong>${escapeHtml(categoryLabel)}</strong>` : ''} of <strong>${escapeHtml(data.tournamentTitle)}</strong>, organised by Chess Knight Club, demonstrating exceptional strategic ability, dedication, and competitive excellence${data.scorePoints ? ` (Score: <strong>${escapeHtml(data.scorePoints)}</strong>)` : ''}.`;

  const infoItems: Array<{ label: string; value: string; icon: string }> = [
    ...(data.categoryName ? [{ label: 'Category', value: data.categoryName, icon: '♔' }] : []),
    ...(data.tournamentDate ? [{ label: 'Tournament Date', value: data.tournamentDate, icon: '📅' }] : []),
    ...(data.tournamentLevel ? [{ label: 'Level', value: data.tournamentLevel, icon: '◈' }] : []),
    ...(rankText ? [{ label: 'Rank', value: rankText, icon: '★' }] : []),
    ...(data.ckcPlayerId ? [{ label: 'CKC Player ID', value: data.ckcPlayerId, icon: 'ID' }] : []),
  ];

  const leftSigName = data.leftSignatoryName?.trim() || '';
  const leftSigTitle = data.leftSignatoryTitle?.trim() || 'Founder / President — Chess Knight Club';
  const rightSigName = data.rightSignatoryName?.trim() || '';
  const rightSigTitle = data.rightSignatoryTitle?.trim() || 'Tournament Director — Chess Knight Club';
  const issueDateText = data.issueDate || data.tournamentDate || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CKC Official Certificate — ${escapeHtml(data.certificateCode)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700&family=Cinzel:wght@600;700;800&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,700&family=Montserrat:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 landscape;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #171717;
      color: #171717;
      font-family: 'Montserrat', system-ui, -apple-system, sans-serif;
    }
    .toolbar {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      background: #171717;
      border-bottom: 1px solid rgba(200, 164, 93, 0.35);
    }
    .toolbar-btn {
      padding: 10px 22px;
      border-radius: 999px;
      border: 1px solid #C8A45D;
      background: #C8A45D;
      color: #171717;
      font-family: 'Montserrat', sans-serif;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
    }
    .toolbar-note {
      color: #F5EFE3;
      font-size: 12px;
      opacity: 0.85;
    }
    .preview-stage {
      display: flex;
      justify-content: center;
      padding: 20px 14px 36px;
      overflow-x: auto;
    }
    .cert-sheet {
      position: relative;
      width: 297mm;
      height: 210mm;
      background-color: #F5EFE3;
      background-image:
        radial-gradient(ellipse at 18% 20%, rgba(255, 255, 255, 0.72) 0%, transparent 55%),
        radial-gradient(ellipse at 82% 76%, rgba(200, 164, 93, 0.14) 0%, transparent 52%),
        linear-gradient(125deg, rgba(200, 164, 93, 0.06) 0%, rgba(255, 255, 255, 0.4) 48%, rgba(114, 47, 55, 0.05) 100%);
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    /* Subtle chessboard corner accents */
    .corner-board {
      position: absolute;
      width: 96px;
      height: 96px;
      opacity: 0.16;
      background-image:
        linear-gradient(45deg, #171717 25%, transparent 25%),
        linear-gradient(-45deg, #171717 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #171717 75%),
        linear-gradient(-45deg, transparent 75%, #171717 75%);
      background-size: 24px 24px;
      background-position: 0 0, 0 12px, 12px -12px, -12px 0;
      pointer-events: none;
    }
    .corner-tl { top: 0; left: 0; border-bottom-right-radius: 48px; }
    .corner-tr { top: 0; right: 0; border-bottom-left-radius: 48px; }
    /* Double-layer Royal Gold & Burgundy frame */
    .frame-outer {
      position: absolute;
      inset: 7mm;
      border: 2.5px solid #C8A45D;
      pointer-events: none;
    }
    .frame-inner {
      position: absolute;
      inset: 9.5mm;
      border: 1px solid rgba(114, 47, 55, 0.45);
      outline: 1px solid rgba(200, 164, 93, 0.7);
      outline-offset: 2px;
      pointer-events: none;
    }
    .watermark {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      opacity: 0.055;
    }
    .watermark svg {
      width: 220px;
      height: 256px;
    }
    .content-inner {
      position: relative;
      z-index: 2;
      flex: 1;
      padding: 13mm 18mm 6mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
    }
    .header-row {
      width: 100%;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      position: relative;
    }
    .brand-center {
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .logo-flank {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ckc-logo {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #C8A45D;
      background: #171717;
    }
    .org-name {
      margin: 5px 0 2px;
      font-family: 'Cinzel', Georgia, serif;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: 0.1em;
      color: #171717;
      text-transform: uppercase;
    }
    .org-tagline {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: 'Montserrat', sans-serif;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.24em;
      color: #722F37;
      text-transform: uppercase;
    }
    .org-tagline::before,
    .org-tagline::after {
      content: '';
      width: 34px;
      height: 1px;
      background: #C8A45D;
    }
    .affiliation-box {
      position: absolute;
      right: 0;
      top: 0;
      display: flex;
      align-items: center;
      gap: 8px;
      text-align: left;
      padding: 6px 10px;
      border: 1px solid rgba(200, 164, 93, 0.5);
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.65);
    }
    .affiliation-box img {
      height: 30px;
      width: auto;
      object-fit: contain;
    }
    .plaque-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin-top: 4px;
    }
    .plaque {
      background: ${plaqueBg};
      border: 2px solid #C8A45D;
      border-radius: 10px;
      padding: 10px 44px;
      box-shadow: 0 6px 18px rgba(23, 23, 23, 0.14);
    }
    .plaque-main {
      margin: 0;
      font-family: 'Cinzel Decorative', 'Cinzel', serif;
      font-size: 28px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: ${plaqueMainColor};
      line-height: 1.1;
    }
    .plaque-sub {
      margin: 3px 0 0;
      font-family: 'Cinzel', serif;
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 0.28em;
      color: ${plaqueTextColor};
      text-transform: uppercase;
    }
    .presented-to {
      margin: 6px 0 2px;
      font-family: 'Cormorant Garamond', Georgia, serif;
      font-style: italic;
      font-size: 17px;
      font-weight: 600;
      color: #44403c;
    }
    .recipient-wrap {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      max-width: 92%;
      border-bottom: 1.5px solid #C8A45D;
      padding: 0 22px 4px;
    }
    .recipient-name {
      margin: 0;
      font-family: 'Cormorant Garamond', Georgia, serif;
      font-style: italic;
      font-weight: 700;
      font-size: ${nameFontSize};
      line-height: 1.08;
      color: #722F37;
      white-space: nowrap;
    }
    .desc-text {
      max-width: 730px;
      margin: 6px auto 0;
      font-family: 'Montserrat', sans-serif;
      font-size: 12.5px;
      line-height: 1.55;
      color: #171717;
    }
    .info-strip {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 8px;
    }
    .info-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 8px;
      border: 1px solid rgba(200, 164, 93, 0.75);
      background: rgba(255, 255, 255, 0.78);
      text-align: left;
    }
    .info-icon {
      font-size: 12px;
      font-weight: 700;
      color: #722F37;
    }
    .info-label {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #57534e;
      line-height: 1.1;
    }
    .info-val {
      font-size: 11px;
      font-weight: 700;
      color: #171717;
      line-height: 1.2;
    }
    .bottom-grid {
      width: 100%;
      margin-top: 8px;
      display: grid;
      grid-template-columns: 1fr 1.15fr 1fr;
      align-items: end;
      gap: 16px;
    }
    .sig-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 0 10px;
    }
    .sig-line {
      width: 195px;
      border-top: 1.5px solid #171717;
      padding-top: 5px;
    }
    .sig-name {
      margin: 0;
      font-family: 'Cinzel', serif;
      font-size: 12.5px;
      font-weight: 700;
      color: #722F37;
    }
    .sig-role {
      margin: 2px 0 0;
      font-size: 10px;
      font-weight: 600;
      color: #292524;
    }
    .verify-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      border-left: 1px solid rgba(200, 164, 93, 0.7);
      border-right: 1px solid rgba(200, 164, 93, 0.7);
      padding: 0 12px;
    }
    .qr-box {
      width: 64px;
      height: 64px;
      padding: 3px;
      background: #FFFFFF;
      border: 1.5px solid #C8A45D;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qr-box img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .verify-meta {
      margin: 4px 0 0;
      font-size: 9.5px;
      font-weight: 700;
      color: #171717;
      letter-spacing: 0.03em;
    }
    .verify-url {
      margin: 1px 0 0;
      font-size: 8.5px;
      color: #44403c;
      word-break: break-all;
    }
    .footer-bar {
      position: relative;
      z-index: 2;
      height: 9.5mm;
      background: #171717;
      border-top: 2px solid #C8A45D;
      color: #F5EFE3;
      padding: 0 18mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.14em;
    }
    .footer-brand {
      font-family: 'Cinzel', serif;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.22em;
      color: #C8A45D;
    }
    @media screen and (max-width: 1180px) {
      .cert-sheet {
        transform: scale(0.84);
        transform-origin: top center;
        margin-bottom: -32mm;
      }
    }
    @media screen and (max-width: 960px) {
      .cert-sheet {
        transform: scale(0.62);
        transform-origin: top center;
        margin-bottom: -76mm;
      }
    }
    @media screen and (max-width: 640px) {
      .cert-sheet {
        transform: scale(0.36);
        transform-origin: top center;
        margin-bottom: -130mm;
      }
    }
    @media print {
      html, body {
        background: #FFFFFF;
        width: 297mm;
        height: 210mm;
      }
      .toolbar { display: none !important; }
      .preview-stage {
        padding: 0;
        display: block;
      }
      .cert-sheet {
        box-shadow: none;
        transform: none !important;
        margin: 0 !important;
        page-break-after: avoid;
        break-after: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="toolbar-btn" onclick="window.print()">Print / Save Official A4 PDF</button>
    <span class="toolbar-note">A4 Landscape (297 × 210 mm) • Enable Background Graphics when saving as PDF</span>
  </div>
  <div class="preview-stage">
    <main class="cert-sheet" role="document" aria-label="Chess Knight Club Official Certificate">
      <div class="corner-board corner-tl"></div>
      <div class="corner-board corner-tr"></div>
      <div class="frame-outer"></div>
      <div class="frame-inner"></div>
      <div class="watermark">${knightWatermarkSvg()}</div>

      <div class="content-inner">
        <header class="header-row">
          <div class="brand-center">
            <div class="logo-flank">
              ${laurelSvg('left', '#C8A45D')}
              <img class="ckc-logo" src="${escapeHtml(logoUrl)}" alt="Chess Knight Club Logo" onerror="this.style.display='none'" />
              ${laurelSvg('right', '#C8A45D')}
            </div>
            <h2 class="org-name">CHESS KNIGHT CLUB</h2>
            <div class="org-tagline">THINK. COMPETE. CONQUER.</div>
          </div>
          ${
            data.affiliationName
              ? `<div class="affiliation-box">
                  ${data.affiliationLogoUrl ? `<img src="${escapeHtml(data.affiliationLogoUrl)}" alt="${escapeHtml(data.affiliationName)}" />` : ''}
                  <div>
                    <div style="font-size:8px;font-weight:700;text-transform:uppercase;color:#57534e;">Affiliated with</div>
                    <div style="font-size:10px;font-weight:700;color:#171717;">${escapeHtml(data.affiliationName)}</div>
                  </div>
                </div>`
              : ''
          }
        </header>

        <section>
          <div class="plaque-wrap">
            ${laurelSvg('left', '#C8A45D')}
            <div class="plaque">
              <h1 class="plaque-main">${escapeHtml(heading.main)}</h1>
              <p class="plaque-sub">${escapeHtml(heading.sub)}</p>
            </div>
            ${laurelSvg('right', '#C8A45D')}
          </div>

          <p class="presented-to">This is proudly presented to</p>
          <div class="recipient-wrap">
            <h3 class="recipient-name">${escapeHtml(data.playerName)}</h3>
          </div>

          <p class="desc-text">${descriptionHtml}</p>

          ${
            infoItems.length > 0
              ? `<div class="info-strip">
                  ${infoItems
                    .map(
                      (item) => `<div class="info-pill">
                        <span class="info-icon">${escapeHtml(item.icon)}</span>
                        <div>
                          <div class="info-label">${escapeHtml(item.label)}</div>
                          <div class="info-val">${escapeHtml(item.value)}</div>
                        </div>
                      </div>`
                    )
                    .join('')}
                </div>`
              : ''
          }
        </section>

        <section class="bottom-grid">
          <div class="sig-col">
            <div class="sig-line">
              ${leftSigName ? `<p class="sig-name">${escapeHtml(leftSigName)}</p>` : ''}
              <p class="sig-role">${escapeHtml(leftSigTitle)}</p>
            </div>
          </div>

          <div class="verify-col">
            <div class="qr-box">
              <img src="${escapeHtml(qrImgUrl)}" alt="Certificate Verification QR Code" />
            </div>
            <p class="verify-meta">Certificate ID: ${escapeHtml(data.certificateCode)} &bull; Issued: ${escapeHtml(issueDateText)}</p>
            <p class="verify-url">Verify: www.chessknightclub.in${escapeHtml(verifyPath)}</p>
          </div>

          <div class="sig-col">
            <div class="sig-line">
              ${rightSigName ? `<p class="sig-name">${escapeHtml(rightSigName)}</p>` : ''}
              <p class="sig-role">${escapeHtml(rightSigTitle)}</p>
            </div>
          </div>
        </section>
      </div>

      <footer class="footer-bar">
        <span>www.chessknightclub.in</span>
        <span class="footer-brand">CHESS KNIGHT CLUB</span>
        <span>THINK. COMPETE. CONQUER.</span>
      </footer>
    </main>
  </div>
</body>
</html>`;
}
