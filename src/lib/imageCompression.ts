export interface CompressedMediaResult {
  dataUrl: string;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

export async function compressImageFile(
  file: File,
  maxDimension = 960,
  targetMaxChars = 220000
): Promise<CompressedMediaResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > targetMaxChars && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > targetMaxChars) {
      const smaller = document.createElement('canvas');
      smaller.width = Math.round(width * 0.7);
      smaller.height = Math.round(height * 0.7);
      const sCtx = smaller.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(canvas, 0, 0, smaller.width, smaller.height);
        dataUrl = smaller.toDataURL('image/jpeg', 0.65);
      }
    }

    const ratio = width / height;
    const aspectRatio: 'landscape' | 'portrait' | 'square' =
      ratio > 1.15 ? 'landscape' : ratio < 0.85 ? 'portrait' : 'square';

    return {
      dataUrl,
      aspectRatio,
      originalBytes: file.size,
      compressedBytes: Math.round((dataUrl.length * 3) / 4),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractVideoPoster(file: File): Promise<CompressedMediaResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => {
        video.currentTime = Math.min(0.5, video.duration || 0);
      };
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error('Unable to read video frame.'));
    });

    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 640, video.videoHeight || 360));
    const width = Math.max(1, Math.round((video.videoWidth || 640) * scale));
    const height = Math.max(1, Math.round((video.videoHeight || 360) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const ratio = width / height;

    return {
      dataUrl,
      aspectRatio: ratio > 1.15 ? 'landscape' : ratio < 0.85 ? 'portrait' : 'square',
      originalBytes: file.size,
      compressedBytes: Math.round((dataUrl.length * 3) / 4),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildCalendarIcs(
  groupName: string,
  memories: Array<{ id: string; title: string; capturedDate: string; location: string }>,
  secrets: Array<{ id: string; title: string; revealDate: string; recipientName: string }>
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MEMORYLANE//Private Friend Scrapbook//EN',
    `X-WR-CALNAME:${groupName} — MEMORYLANE`,
  ];

  for (const mem of memories.slice(0, 40)) {
    const dt = mem.capturedDate.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:mem-${mem.id}@memorylane.internal`,
      `DTSTART;VALUE=DATE:${dt}`,
      `RRULE:FREQ=YEARLY`,
      `SUMMARY:On This Day — ${mem.title.replace(/[\r\n,;]/g, ' ')}`,
      `LOCATION:${(mem.location || groupName).replace(/[\r\n,;]/g, ' ')}`,
      'END:VEVENT'
    );
  }

  for (const sec of secrets.slice(0, 20)) {
    const dt = sec.revealDate.replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:sec-${sec.id}@memorylane.internal`,
      `DTSTART;VALUE=DATE:${dt}`,
      `SUMMARY:Secret Reveal for ${sec.recipientName.replace(/[\r\n,;]/g, ' ')} — ${sec.title.replace(/[\r\n,;]/g, ' ')}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface UpscaleResult {
  dataUrl: string;
  originalWidth: number;
  originalHeight: number;
  upscaledWidth: number;
  upscaledHeight: number;
  scaleFactor: 2 | 4;
}

export async function upscaleImageAsset(
  src: string,
  scaleFactor: 2 | 4 = 2,
  sharpenStrength = 0.42
): Promise<UpscaleResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.referrerPolicy = 'no-referrer';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to load image for upscaling.'));
    el.src = src;
  });

  const origW = img.naturalWidth || img.width || 800;
  const origH = img.naturalHeight || img.height || 600;
  // Cap maximum output dimension to 3840px so browser memory stays smooth
  const maxDim = 3840;
  const requestedW = origW * scaleFactor;
  const requestedH = origH * scaleFactor;
  const clamp = Math.min(1, maxDim / Math.max(requestedW, requestedH));
  const targetW = Math.max(origW, Math.round(requestedW * clamp));
  const targetH = Math.max(origH, Math.round(requestedH * clamp));

  // Progressive multi-pass upscaling preserves smoother diagonal edges than single-pass
  let currentCanvas = document.createElement('canvas');
  currentCanvas.width = origW;
  currentCanvas.height = origH;
  const initCtx = currentCanvas.getContext('2d');
  if (!initCtx) throw new Error('Canvas context unavailable.');
  initCtx.drawImage(img, 0, 0, origW, origH);

  const steps = scaleFactor === 4 ? 2 : 1;
  for (let s = 1; s <= steps; s++) {
    const nextW = s === steps ? targetW : Math.round((origW + targetW) / 2);
    const nextH = s === steps ? targetH : Math.round((origH + targetH) / 2);
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = nextW;
    nextCanvas.height = nextH;
    const ctx = nextCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(currentCanvas, 0, 0, nextW, nextH);
    currentCanvas = nextCanvas;
  }

  // Apply subtle 3x3 unsharp-mask convolution for crisp print detail
  const finalCtx = currentCanvas.getContext('2d');
  if (finalCtx && sharpenStrength > 0) {
    const { width, height } = currentCanvas;
    const imageData = finalCtx.getImageData(0, 0, width, height);
    const srcBuf = new Uint8ClampedArray(imageData.data);
    const dstBuf = imageData.data;
    const amt = sharpenStrength;
    const center = 1 + 4 * amt;
    const edge = -amt;

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width * 4;
      for (let x = 1; x < width - 1; x++) {
        const idx = rowOffset + x * 4;
        const up = idx - width * 4;
        const down = idx + width * 4;
        const left = idx - 4;
        const right = idx + 4;
        for (let c = 0; c < 3; c++) {
          const val =
            srcBuf[idx + c] * center +
            (srcBuf[up + c] + srcBuf[down + c] + srcBuf[left + c] + srcBuf[right + c]) * edge;
          dstBuf[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
        }
      }
    }
    finalCtx.putImageData(imageData, 0, 0);
  }

  const dataUrl = currentCanvas.toDataURL('image/jpeg', 0.94);
  return {
    dataUrl,
    originalWidth: origW,
    originalHeight: origH,
    upscaledWidth: currentCanvas.width,
    upscaledHeight: currentCanvas.height,
    scaleFactor,
  };
}

