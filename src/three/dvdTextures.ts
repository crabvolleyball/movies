import * as THREE from 'three';
import type { Movie } from '../types/movie';

export function createWalnutWoodTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#3B281D';
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const wave = Math.sin(y * 0.14) * 10 + Math.cos(y * 0.05) * 14;
    const tone = Math.max(0, Math.min(255, Math.round(52 + wave * 0.55 + ((y * 17) % 13) - 6)));
    ctx.fillStyle = `rgb(${tone + 14}, ${Math.round(tone * 0.72)}, ${Math.round(tone * 0.48)})`;
    ctx.fillRect(0, y, size, 1);

    const bTone = Math.max(40, Math.min(215, Math.round(128 + wave * 1.4)));
    bCtx.fillStyle = `rgb(${bTone}, ${bTone}, ${bTone})`;
    bCtx.fillRect(0, y, size, 1);
  }

  // Subtle vertical plank join lines
  ctx.fillStyle = 'rgba(18, 10, 6, 0.28)';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, size - 2, size, 2);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth - 10) {
      lines[maxLines - 1] = last.slice(0, Math.max(1, last.length - 3)) + '...';
    }
  }
  return lines;
}

function formatShortBadge(format: Movie['format']): string {
  switch (format) {
    case '4K UHD':
      return '4K';
    case 'Criterion':
      return 'CRIT';
    case 'Blu-ray':
      return 'BLU';
    default:
      return 'DVD';
  }
}

export function createSpineTexture(movie: Movie, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base spine color
  ctx.fillStyle = movie.spineColor || '#1E242B';
  ctx.fillRect(0, 0, w, h);

  // Subtle side shading for physical paper curve
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.32)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.8, 'rgba(0,0,0,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Accent bar near top & bottom
  ctx.fillStyle = movie.accentColor || '#E08E36';
  ctx.fillRect(10, 14, w - 20, 8);
  ctx.fillRect(10, h - 22, w - 20, 6);

  // Format badge at top
  ctx.fillStyle = '#F5F2EB';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatShortBadge(movie.format), w / 2, 46);

  // Year at bottom
  ctx.fillStyle = 'rgba(245, 242, 235, 0.78)';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(String(movie.year), w / 2, h - 46);

  // Vertical title along spine
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#F5F2EB';
  const titleText = movie.title.length > 28 ? movie.title.slice(0, 26) + '...' : movie.title;
  const fontSize = movie.title.length > 20 ? 22 : 26;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleText, 0, 0, h - 145);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export interface SpineAtlasEntry {
  page: number;
  u0: number;
  v0: number;
  uScale: number;
  vScale: number;
}

export function createSpineAtlasPages(
  movies: Movie[],
  maxAnisotropy: number
): { pages: THREE.CanvasTexture[]; entries: Map<string, SpineAtlasEntry> } {
  const cols = 32;
  const rows = 8;
  const perPage = cols * rows; // 256 per 2048x2048 atlas
  const cellW = 64;
  const cellH = 256;
  const atlasW = cols * cellW;
  const atlasH = rows * cellH;

  const numPages = Math.max(1, Math.ceil(movies.length / perPage));
  const pages: THREE.CanvasTexture[] = [];
  const entries = new Map<string, SpineAtlasEntry>();

  for (let p = 0; p < numPages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = atlasW;
    canvas.height = atlasH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#181512';
    ctx.fillRect(0, 0, atlasW, atlasH);

    const chunk = movies.slice(p * perPage, (p + 1) * perPage);
    chunk.forEach((movie, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = col * cellW;
      const y = row * cellH;

      // Spine background
      ctx.fillStyle = movie.spineColor || '#1E242B';
      ctx.fillRect(x, y, cellW, cellH);

      // Physical spine curvature shading
      const grad = ctx.createLinearGradient(x, 0, x + cellW, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0.34)');
      grad.addColorStop(0.24, 'rgba(255,255,255,0.08)');
      grad.addColorStop(0.78, 'rgba(0,0,0,0.05)');
      grad.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cellW, cellH);

      // Accent bands
      ctx.fillStyle = movie.accentColor || '#E08E36';
      ctx.fillRect(x + 6, y + 8, cellW - 12, 4);
      ctx.fillRect(x + 6, y + cellH - 12, cellW - 12, 3);

      // Format badge
      ctx.fillStyle = '#F5F2EB';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(formatShortBadge(movie.format), x + cellW / 2, y + 24);

      // Release year
      ctx.fillStyle = 'rgba(245, 242, 235, 0.78)';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillText(String(movie.year), x + cellW / 2, y + cellH - 24);

      // Vertical spine title
      ctx.save();
      ctx.translate(x + cellW / 2, y + cellH / 2);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#F5F2EB';
      const titleText = movie.title.length > 26 ? movie.title.slice(0, 24) + '...' : movie.title;
      const fontSize = movie.title.length > 18 ? 11 : 13;
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleText, 0, 0, cellH - 72);
      ctx.restore();

      const padU = 1 / atlasW;
      const padV = 1 / atlasH;
      entries.set(movie.id, {
        page: p,
        u0: col / cols + padU,
        v0: 1 - (row + 1) / rows + padV,
        uScale: 1 / cols - padU * 2,
        vScale: 1 / rows - padV * 2,
      });
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    pages.push(tex);
  }

  return { pages, entries };
}

export function createHardwoodFloorTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const plankRows = 8;
  const plankH = size / plankRows;

  for (let r = 0; r < plankRows; r++) {
    const y0 = r * plankH;
    const joints = r % 2 === 0 ? [0, 210, 420, size] : [0, 120, 340, size];
    for (let j = 0; j < joints.length - 1; j++) {
      const x0 = joints[j];
      const pw = joints[j + 1] - x0;
      const shade = ((r * 13 + j * 29) % 14) - 7;
      const red = 58 + shade;
      const green = 39 + Math.round(shade * 0.7);
      const blue = 26 + Math.round(shade * 0.5);
      ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      ctx.fillRect(x0, y0, pw, plankH);

      // Subtle horizontal wood grain streaks
      for (let g = 0; g < 10; g++) {
        const gy = y0 + ((g * 7 + j * 11) % Math.max(1, plankH - 2));
        ctx.fillStyle = g % 2 === 0 ? 'rgba(20, 11, 6, 0.14)' : 'rgba(130, 90, 56, 0.08)';
        ctx.fillRect(x0 + 2, gy, Math.max(1, pw - 4), 1.5);
      }

      // Plank seams
      ctx.fillStyle = 'rgba(15, 9, 5, 0.55)';
      ctx.fillRect(x0, y0, pw, 2);
      ctx.fillRect(x0, y0, 2, plankH);

      const rTone = 172 + ((r * 7 + j * 19) % 34);
      rCtx.fillStyle = `rgb(${rTone}, ${rTone}, ${rTone})`;
      rCtx.fillRect(x0, y0, pw, plankH);
      rCtx.fillStyle = '#e0e0e0';
      rCtx.fillRect(x0, y0, pw, 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(7, 7);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(7, 7);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createPersianRugTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich burgundy wool field
  ctx.fillStyle = '#4A1B19';
  ctx.fillRect(0, 0, w, h);

  // Outer navy/charcoal border
  ctx.strokeStyle = '#1E242D';
  ctx.lineWidth = 28;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  // Inner ochre gold trim
  ctx.strokeStyle = '#C9893B';
  ctx.lineWidth = 5;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.strokeStyle = '#9D6229';
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, w - 104, h - 104);

  // Central diamond medallion
  ctx.fillStyle = '#1E242D';
  ctx.beginPath();
  ctx.moveTo(w / 2, 82);
  ctx.lineTo(w - 110, h / 2);
  ctx.lineTo(w / 2, h - 82);
  ctx.lineTo(110, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#C9893B';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner warm amber rosette
  ctx.fillStyle = '#6E2B22';
  ctx.beginPath();
  ctx.moveTo(w / 2, 122);
  ctx.lineTo(w - 175, h / 2);
  ctx.lineTo(w / 2, h - 122);
  ctx.lineTo(175, h / 2);
  ctx.closePath();
  ctx.fill();

  // Subtle woven fiber grain
  ctx.fillStyle = 'rgba(255, 240, 215, 0.04)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let x = 0; x < w; x += 4) {
    ctx.fillRect(x, 0, 1, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBookcasePlaqueTexture(
  label: string,
  rangeLabel: string,
  isFocused: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isFocused ? '#291D12' : '#181411';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isFocused ? '#F0A84B' : '#B68542';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = isFocused ? '#F0A84B' : '#D5A45A';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), w / 2, 42);

  ctx.fillStyle = '#F5F2EB';
  ctx.font = '700 34px "Bricolage Grotesque", sans-serif';
  ctx.fillText(rangeLabel, w / 2, 86, w - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function drawFrontCoverCanvas(
  canvas: HTMLCanvasElement,
  movie: Movie,
  posterImg?: HTMLImageElement
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = movie.spineColor || '#1C1A17';
  ctx.fillRect(0, 0, w, h);

  if (posterImg) {
    // Cover fit poster image
    const imgRatio = posterImg.width / posterImg.height;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    let dx = 0;
    let dy = 0;
    if (imgRatio > boxRatio) {
      drawH = h;
      drawW = h * imgRatio;
      dx = (w - drawW) / 2;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      dy = (h - drawH) / 2;
    }
    ctx.drawImage(posterImg, dx, dy, drawW, drawH);

    // Bottom scrim for legibility
    const scrim = ctx.createLinearGradient(0, h * 0.56, 0, h);
    scrim.addColorStop(0, 'rgba(10, 9, 8, 0)');
    scrim.addColorStop(0.55, 'rgba(10, 9, 8, 0.72)');
    scrim.addColorStop(1, 'rgba(10, 9, 8, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.56, w, h * 0.44);
  } else {
    // Procedural Criterion / Collector's Edition artwork
    const rad = ctx.createRadialGradient(w * 0.65, h * 0.34, 24, w * 0.5, h * 0.4, w * 0.85);
    rad.addColorStop(0, `${movie.accentColor}66`);
    rad.addColorStop(0.55, `${movie.accentColor}22`);
    rad.addColorStop(1, 'rgba(12, 11, 10, 0.95)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Geometric cinema frame rings
    ctx.strokeStyle = `${movie.accentColor}55`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.38, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 242, 235, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 58, w - 48, h - 84);

    // Subtle film sprocket accents
    ctx.fillStyle = 'rgba(245, 242, 235, 0.1)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(34, 140 + i * 34, 10, 18);
      ctx.fillRect(w - 44, 140 + i * 34, 10, 18);
    }

    // Center monogram / genre mark
    ctx.fillStyle = movie.accentColor || '#E08E36';
    ctx.font = '700 44px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = movie.title
      .split(/\s+/)
      .filter((word) => word.length > 0 && !['the', 'a', 'an', 'of', 'in'].includes(word.toLowerCase()))
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('');
    ctx.fillText(initials || movie.title[0].toUpperCase(), w * 0.5, h * 0.38);
  }

  // Top format header bar
  ctx.fillStyle = 'rgba(12, 11, 10, 0.88)';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = movie.accentColor || '#E08E36';
  ctx.fillRect(0, 40, w, 3);

  ctx.fillStyle = '#F5F2EB';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(movie.format.toUpperCase(), 18, 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(245, 242, 235, 0.72)';
  ctx.fillText(`${movie.year} · ${movie.runtimeMin}M`, w - 18, 21);

  // Title + Director block at bottom
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F5F2EB';
  ctx.font = '700 30px "Bricolage Grotesque", sans-serif';
  const titleLines = wrapLines(ctx, movie.title, w - 48, 3);
  const baseTitleY = h - 98 - (titleLines.length - 1) * 34;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 24, baseTitleY + idx * 34);
  });

  ctx.fillStyle = movie.accentColor || '#E08E36';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(movie.director.toUpperCase(), 24, h - 54, w - 48);

  ctx.fillStyle = 'rgba(245, 242, 235, 0.72)';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(movie.genres.slice(0, 3).join(' · '), 24, h - 28, w - 48);
}

export function createFrontCoverTexture(
  movie: Movie,
  maxAnisotropy: number,
  onImageLoaded?: () => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 540;
  drawFrontCoverCanvas(canvas, movie);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  if (movie.coverUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const proxied =
      movie.coverUrl.startsWith('/') || movie.coverUrl.startsWith('data:')
        ? movie.coverUrl
        : `/api/image-proxy?url=${encodeURIComponent(movie.coverUrl)}`;
    img.onload = () => {
      drawFrontCoverCanvas(canvas, movie, img);
      texture.needsUpdate = true;
      onImageLoaded?.();
    };
    img.onerror = () => {
      // Try direct URL if server proxy unavailable (e.g. static GitHub Pages build)
      if (proxied !== movie.coverUrl) {
        const direct = new Image();
        direct.crossOrigin = 'anonymous';
        direct.onload = () => {
          drawFrontCoverCanvas(canvas, movie, direct);
          texture.needsUpdate = true;
          onImageLoaded?.();
        };
        direct.src = movie.coverUrl!;
      }
    };
    img.src = proxied;
  }

  return texture;
}

export function createBackCoverTexture(movie: Movie, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 384;
  const h = 540;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141210';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = movie.accentColor || '#E08E36';
  ctx.fillRect(0, 0, w, 6);

  ctx.fillStyle = '#F5F2EB';
  ctx.font = '700 22px "Bricolage Grotesque", sans-serif';
  ctx.fillText(movie.title, 24, 48, w - 48);

  ctx.fillStyle = 'rgba(245, 242, 235, 0.65)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(`DIR. ${movie.director} · ${movie.year} · ${movie.rating}`, 24, 78, w - 48);

  ctx.fillStyle = 'rgba(245, 242, 235, 0.85)';
  ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
  const lines = wrapLines(ctx, movie.synopsis, w - 48, 8);
  lines.forEach((line, i) => {
    ctx.fillText(line, 24, 130 + i * 24);
  });

  // Vibes footer
  ctx.fillStyle = movie.accentColor || '#E08E36';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`VIBES: ${movie.vibes.join(' · ')}`, 24, h - 108, w - 48);

  // Collector barcode graphic
  ctx.fillStyle = '#F5F2EB';
  ctx.fillRect(24, h - 74, 120, 42);
  ctx.fillStyle = '#11100F';
  for (let x = 30; x < 138; x += 5) {
    const barW = (x * 7) % 3 === 0 ? 3 : 1.5;
    ctx.fillRect(x, h - 68, barW, 30);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}
