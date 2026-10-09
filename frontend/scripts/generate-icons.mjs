import { createCanvas } from 'canvas';
import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function generateIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // Blue background
  ctx.fillStyle = '#1A56DB';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(0, 0, size, size, size * 0.2);
  } else {
    // Custom rounded rect fallback
    const r = size * 0.2;
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
  }
  ctx.fill();

  // White text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${Math.round(size * 0.35)}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SP', size / 2, size / 2);

  return canvas.toBuffer('image/png');
}

const pubDir = resolve(__dirname, '../public');
writeFileSync(resolve(pubDir, 'icon-192.png'), generateIcon(192));
writeFileSync(resolve(pubDir, 'icon-512.png'), generateIcon(512));
console.log('Icons generated successfully');
