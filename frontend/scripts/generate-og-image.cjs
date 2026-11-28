const fs = require('fs');
const path = require('path');
const { createCanvas } = require('../node_modules/canvas');

function generateOGImage() {
  const width = 1200;
  const height = 630;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Helper function for rounded rectangles
  function roundRect(ctx, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 1. Deep modern gradient background (#0A1128 to #1A56DB)
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#060B1C');
  bgGrad.addColorStop(0.35, '#0A132E');
  bgGrad.addColorStop(0.7, '#0D2258');
  bgGrad.addColorStop(1, '#1648A8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Refined ambient radial glows
  // Top right royal blue glow
  const topGlow = ctx.createRadialGradient(1030, 110, 40, 1030, 110, 500);
  topGlow.addColorStop(0, 'rgba(26, 86, 219, 0.44)');
  topGlow.addColorStop(0.5, 'rgba(30, 64, 175, 0.20)');
  topGlow.addColorStop(1, 'rgba(10, 17, 40, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  // Bottom right emerald/cyan glow
  const emeraldGlow = ctx.createRadialGradient(960, 520, 30, 960, 520, 400);
  emeraldGlow.addColorStop(0, 'rgba(16, 185, 129, 0.20)');
  emeraldGlow.addColorStop(0.5, 'rgba(6, 95, 70, 0.07)');
  emeraldGlow.addColorStop(1, 'rgba(10, 17, 40, 0)');
  ctx.fillStyle = emeraldGlow;
  ctx.fillRect(0, 0, width, height);

  // Top left electric glow behind SchoolPay emblem
  const leftGlow = ctx.createRadialGradient(160, 100, 20, 160, 100, 340);
  leftGlow.addColorStop(0, 'rgba(0, 117, 225, 0.25)');
  leftGlow.addColorStop(1, 'rgba(10, 17, 40, 0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, width, height);

  // 3. Subtle background geometric grid & accents
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let x = 60; x < width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 60; y < height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Concentric decorative fintech rings in upper right
  ctx.lineWidth = 1.2;
  for (let r = 160; r <= 380; r += 55) {
    ctx.beginPath();
    ctx.arc(1060, 90, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.08)';
    ctx.stroke();
  }

  // Outer framing inset border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 16, 16, width - 32, height - 32, 16);
  ctx.stroke();

  // 4. Header: SchoolPay Brand Logo Emblem + Typography
  const logoX = 65;
  const logoY = 54;
  const logoSize = 48;

  // Draw Shield Emblem
  ctx.save();
  ctx.translate(logoX, logoY);

  // Outer shield background
  ctx.fillStyle = '#111E38';
  ctx.strokeStyle = 'rgba(0, 117, 225, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const s = logoSize / 40;
  ctx.moveTo(20 * s, 3 * s);
  ctx.lineTo(6 * s, 8.5 * s);
  ctx.lineTo(6 * s, 20.2 * s);
  ctx.bezierCurveTo(6 * s, 28.8 * s, 12 * s, 36.3 * s, 20 * s, 38.5 * s);
  ctx.bezierCurveTo(28 * s, 36.3 * s, 34 * s, 28.8 * s, 34 * s, 20.2 * s);
  ctx.lineTo(34 * s, 8.5 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Graduation crest diamond
  const crestGrad = ctx.createLinearGradient(10 * s, 7 * s, 30 * s, 16.6 * s);
  crestGrad.addColorStop(0, '#0075E1');
  crestGrad.addColorStop(0.52, '#10B981');
  crestGrad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = crestGrad;
  ctx.beginPath();
  ctx.moveTo(20 * s, 7 * s);
  ctx.lineTo(30 * s, 11.8 * s);
  ctx.lineTo(20 * s, 16.6 * s);
  ctx.lineTo(10 * s, 11.8 * s);
  ctx.closePath();
  ctx.fill();

  // Kinetic payment waves
  ctx.beginPath();
  ctx.strokeStyle = crestGrad;
  ctx.lineWidth = 3.6 * s;
  ctx.lineCap = 'round';
  ctx.moveTo(12 * s, 22 * s);
  ctx.quadraticCurveTo(19.5 * s, 26 * s, 27 * s, 21 * s);
  ctx.stroke();

  ctx.beginPath();
  const wave2Grad = ctx.createLinearGradient(15 * s, 29 * s, 26 * s, 27 * s);
  wave2Grad.addColorStop(0, '#0075E1');
  wave2Grad.addColorStop(1, '#38BDF8');
  ctx.strokeStyle = wave2Grad;
  ctx.lineWidth = 3 * s;
  ctx.moveTo(15 * s, 28 * s);
  ctx.quadraticCurveTo(20.2 * s, 31 * s, 26 * s, 27 * s);
  ctx.stroke();

  // Core spark
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(20 * s, 20.5 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // SchoolPay Typography
  const brandTextX = logoX + logoSize + 14;
  ctx.font = 'bold 44px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('School', brandTextX, logoY + 38);

  const schoolWidth = ctx.measureText('School').width;
  const payGrad = ctx.createLinearGradient(
    brandTextX + schoolWidth,
    logoY + 10,
    brandTextX + schoolWidth + 90,
    logoY + 40
  );
  payGrad.addColorStop(0, '#38BDF8');
  payGrad.addColorStop(0.55, '#34D399');
  payGrad.addColorStop(1, '#FBBF24');
  ctx.fillStyle = payGrad;
  ctx.fillText('Pay', brandTextX + schoolWidth, logoY + 38);

  // Badge next to brand: "ETHIOPIA"
  const payWidth = ctx.measureText('Pay').width;
  const etBadgeX = brandTextX + schoolWidth + payWidth + 16;
  const etBadgeY = logoY + 10;
  ctx.fillStyle = 'rgba(0, 117, 225, 0.16)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, etBadgeX, etBadgeY, 110, 30, 15);
  ctx.fill();
  ctx.stroke();

  // Ethiopian flag micro dots (Green, Yellow, Red)
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(etBadgeX + 16, etBadgeY + 15, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(etBadgeX + 26, etBadgeY + 15, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(etBadgeX + 36, etBadgeY + 15, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 12px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#E0F2FE';
  ctx.fillText('ETHIOPIA', etBadgeX + 46, etBadgeY + 20);

  // Top Right Trust Badge: "MoE & National Bank Standard"
  const trustBadgeX = 880;
  const trustBadgeY = logoY + 8;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, trustBadgeX, trustBadgeY, 255, 34, 17);
  ctx.fill();
  ctx.stroke();

  // Lock dot / shield
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(trustBadgeX + 18, trustBadgeY + 17, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(trustBadgeX + 18, trustBadgeY + 17, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 13px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#6EE7B7';
  ctx.fillText('MoE & National Bank Standard', trustBadgeX + 30, trustBadgeY + 22);

  // 5. Left Hero Section: Tagline & Description
  const leftX = 65;
  const contentStartY = 158;

  // Overline
  ctx.font = 'bold 14px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('NEXT-GEN SCHOOL PAYMENT INFRASTRUCTURE', leftX, contentStartY);

  // Main Prominent Tagline (Large, Crisp)
  ctx.font = 'bold 44px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Modern School Payment', leftX, contentStartY + 50);
  ctx.fillText('Platform for Ethiopia', leftX, contentStartY + 102);

  // Description / Subtitle
  ctx.font = '500 20px "Liberation Sans", "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('Automate tuition collection, 13-month Ethiopian calendar', leftX, contentStartY + 148);
  ctx.fillText('reconciliation, and instant Telebirr & CBE Birr settlement.', leftX, contentStartY + 178);

  // Payment Rails Showcase (Telebirr & CBE Birr pill buttons)
  const railY = contentStartY + 214;

  // Telebirr Rail
  const telebirrW = 205;
  ctx.fillStyle = 'rgba(0, 117, 225, 0.16)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, leftX, railY, telebirrW, 52, 14);
  ctx.fill();
  ctx.stroke();

  // Telebirr circle icon
  ctx.fillStyle = '#0075E1';
  ctx.beginPath();
  ctx.arc(leftX + 26, railY + 26, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 15px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('tb', leftX + 19, railY + 31);

  ctx.font = 'bold 16px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Telebirr', leftX + 48, railY + 25);
  ctx.font = 'bold 11px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('INSTANT WEBHOOK', leftX + 48, railY + 41);

  // CBE Birr Rail
  const cbeX = leftX + telebirrW + 16;
  const cbeW = 205;
  ctx.fillStyle = 'rgba(124, 58, 237, 0.16)';
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.45)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, cbeX, railY, cbeW, 52, 14);
  ctx.fill();
  ctx.stroke();

  // CBE circle icon
  ctx.fillStyle = '#7C3AED';
  ctx.beginPath();
  ctx.arc(cbeX + 26, railY + 26, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 13px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#F59E0B';
  ctx.fillText('CBE', cbeX + 13, railY + 31);

  ctx.font = 'bold 16px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('CBE Birr', cbeX + 48, railY + 25);
  ctx.font = 'bold 11px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#C084FC';
  ctx.fillText('DIRECT SETTLEMENT', cbeX + 48, railY + 41);

  // Bank Transfer / Double-Entry Ledger
  const ledgerX = cbeX + cbeW + 16;
  const ledgerW = 195;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.4)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, ledgerX, railY, ledgerW, 52, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(ledgerX + 26, railY + 26, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px "Liberation Sans", sans-serif';
  ctx.fillText('✓', ledgerX + 21, railY + 31);

  ctx.font = 'bold 15px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Double-Entry', ledgerX + 48, railY + 25);
  ctx.font = 'bold 11px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#6EE7B7';
  ctx.fillText('AUDIT-READY LEDGER', ledgerX + 48, railY + 41);

  // 6. Right Side: Premium Glassmorphic Payment Voucher / Card Mockup
  const cardX = 735;
  const cardY = 145;
  const cardW = 400;
  const cardH = 345;

  // Card background shadow glow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;

  // Glass card body
  const cardGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardGrad.addColorStop(0, 'rgba(15, 23, 42, 0.88)');
  cardGrad.addColorStop(1, 'rgba(23, 37, 84, 0.72)');
  ctx.fillStyle = cardGrad;
  roundRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.restore();

  // Card border
  const cardBorderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardBorderGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  cardBorderGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)');
  cardBorderGrad.addColorStop(1, 'rgba(16, 185, 129, 0.2)');
  ctx.strokeStyle = cardBorderGrad;
  ctx.lineWidth = 1.5;
  roundRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.stroke();

  // Inside Card: Header
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(cardX + 34, cardY + 36, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 15px "Liberation Sans", sans-serif';
  ctx.fillText('✓', cardX + 28, cardY + 42);

  ctx.font = 'bold 17px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Payment Verified', cardX + 60, cardY + 34);

  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('TXN: SP-2017-9841 • 380ms', cardX + 60, cardY + 50);

  // Status badge on card header right
  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, cardX + cardW - 105, cardY + 22, 85, 28, 14);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 11px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#34D399';
  ctx.fillText('SETTLED', cardX + cardW - 90, cardY + 40);

  // Divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 20, cardY + 68);
  ctx.lineTo(cardX + cardW - 20, cardY + 68);
  ctx.stroke();

  // Amount Block
  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('COLLECTED TUITION AMOUNT', cardX + 24, cardY + 93);

  ctx.font = 'bold 34px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('ETB 14,500.00', cardX + 24, cardY + 130);

  // Student & Academic Details Box
  const detailBoxY = cardY + 148;
  const detailBoxH = 126;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  roundRect(ctx, cardX + 20, detailBoxY, cardW - 40, detailBoxH, 12);
  ctx.fill();
  ctx.stroke();

  // Row 1: Student
  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Student Name', cardX + 34, detailBoxY + 26);
  ctx.font = 'bold 14px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#F1F5F9';
  ctx.fillText('Yonas Abebe (Grade 8-A)', cardX + 160, detailBoxY + 26);

  // Row 2: Ethiopian Calendar Month
  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Billing Month', cardX + 34, detailBoxY + 54);
  ctx.font = 'bold 14px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('Meskerem 2017 E.C.', cardX + 160, detailBoxY + 54);

  // Row 3: Payment Rail
  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Payment Channel', cardX + 34, detailBoxY + 82);
  ctx.font = 'bold 14px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#34D399';
  ctx.fillText('Telebirr App • 0911****42', cardX + 160, detailBoxY + 82);

  // Row 4: Digital Receipt
  ctx.font = '12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Receipt Status', cardX + 34, detailBoxY + 110);
  ctx.font = 'bold 12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#FBBF24';
  ctx.fillText('MoE Compliant PDF & SMS', cardX + 160, detailBoxY + 110);

  // Card Footer Note
  ctx.font = 'bold 12px "Liberation Sans", sans-serif';
  ctx.fillStyle = '#34D399';
  ctx.fillText('✓ Reconciled into School Bank Account & Ledger', cardX + 24, cardY + 312);

  // 7. Bottom Pill Badges (Ensuring NO clipping, >= 50px margin from all edges)
  const pillsY = 525;
  const pillHeight = 48;
  const pillWidth = 342;
  const pillGap = 21;

  const pills = [
    {
      text: 'Telebirr & CBE Birr Instant Pay',
      color: '#38BDF8',
    },
    {
      text: 'Ethiopian Calendar (Meskerem - Sene)',
      color: '#FBBF24',
    },
    {
      text: 'Digital Receipts & Double-Entry Ledger',
      color: '#34D399',
    },
  ];

  pills.forEach((pill, idx) => {
    const x = leftX + idx * (pillWidth + pillGap);

    // Pill background
    const pillGrad = ctx.createLinearGradient(x, pillsY, x + pillWidth, pillsY + pillHeight);
    pillGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    pillGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
    ctx.fillStyle = pillGrad;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, x, pillsY, pillWidth, pillHeight, 24);
    ctx.fill();
    ctx.stroke();

    // Colored accent dot
    ctx.fillStyle = pill.color;
    ctx.beginPath();
    ctx.arc(x + 22, pillsY + 24, 5, 0, Math.PI * 2);
    ctx.fill();

    // Subtle outer halo around dot
    ctx.fillStyle = pill.color.replace(')', ', 0.3)').replace('#', 'rgba(');
    // Draw text
    ctx.font = 'bold 14px "Liberation Sans", "DejaVu Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(pill.text, x + 36, pillsY + 29);
  });

  const totalPillRight = leftX + 2 * (pillWidth + pillGap) + pillWidth;
  console.log(`Pills end at X=${totalPillRight}, Canvas width=${width}, Right margin=${width - totalPillRight}px`);
  console.log(`Pills bottom at Y=${pillsY + pillHeight}, Canvas height=${height}, Bottom margin=${height - (pillsY + pillHeight)}px`);

  // Save to frontend/public/images/og-schoolpay.png
  const outputPath = path.join(__dirname, '../public/images/og-schoolpay.png');
  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync(outputPath, buffer);

  console.log(`Generated OG Image saved to ${outputPath}`);
  console.log(`Size: ${buffer.length} bytes (${(buffer.length / 1024).toFixed(1)} KB)`);
}

generateOGImage();
