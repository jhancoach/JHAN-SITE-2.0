export type AnnotationTool =
  | 'pen'
  | 'highlighter'
  | 'arrow'
  | 'circle'
  | 'rect'
  | 'text'
  | 'eraser';

export interface NormalizedPoint {
  x: number; // 0..1 relative to canvas width
  y: number; // 0..1 relative to canvas height
}

export interface AnnotationItem {
  id: string;
  tool: Exclude<AnnotationTool, 'eraser'>;
  color: string;
  size: number; // base pixel width at 1280px reference width
  points: NormalizedPoint[];
  text?: string;
}

export const ANNOTATION_COLORS = [
  { name: 'Verde LOUD', value: '#3AFF00' },
  { name: 'Vermelho', value: '#EF4444' },
  { name: 'Amarelo', value: '#FACC15' },
  { name: 'Azul Ciano', value: '#38BDF8' },
  { name: 'Laranja', value: '#FB923C' },
  { name: 'Branco', value: '#FFFFFF' },
];

export const STROKE_SIZES = [
  { label: 'Fino', value: 3 },
  { label: 'Médio', value: 6 },
  { label: 'Grosso', value: 12 },
];

export const drawAnnotationItem = (
  ctx: CanvasRenderingContext2D,
  item: AnnotationItem,
  width: number,
  height: number
) => {
  if (!item.points.length) return;
  const scaleFactor = Math.max(0.65, width / 1280);
  const strokeWidth = item.size * scaleFactor;

  ctx.save();
  ctx.strokeStyle = item.color;
  ctx.fillStyle = item.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.tool === 'highlighter') {
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = strokeWidth * 3.2;
  } else {
    ctx.globalAlpha = 1;
    ctx.lineWidth = strokeWidth;
  }

  if (item.tool === 'pen' || item.tool === 'highlighter') {
    if (item.points.length === 1) {
      const p = item.points[0];
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(item.points[0].x * width, item.points[0].y * height);
      for (let i = 1; i < item.points.length - 1; i++) {
        const curr = item.points[i];
        const next = item.points[i + 1];
        const midX = ((curr.x + next.x) / 2) * width;
        const midY = ((curr.y + next.y) / 2) * height;
        ctx.quadraticCurveTo(curr.x * width, curr.y * height, midX, midY);
      }
      const last = item.points[item.points.length - 1];
      ctx.lineTo(last.x * width, last.y * height);
      ctx.stroke();
    }
  } else if (item.tool === 'arrow' && item.points.length >= 2) {
    const start = item.points[0];
    const end = item.points[item.points.length - 1];
    const x1 = start.x * width;
    const y1 = start.y * height;
    const x2 = end.x * width;
    const y2 = end.y * height;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len > 2) {
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(14 * scaleFactor, strokeWidth * 3.2);

      // Subtle dark outline for contrast on any background
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = strokeWidth + 3 * scaleFactor;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (item.tool === 'circle' && item.points.length >= 2) {
    const start = item.points[0];
    const end = item.points[item.points.length - 1];
    const cx = ((start.x + end.x) / 2) * width;
    const cy = ((start.y + end.y) / 2) * height;
    const rx = Math.abs((end.x - start.x) * width) / 2;
    const ry = Math.abs((end.y - start.y) * height) / 2;

    if (rx > 1 || ry > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = strokeWidth + 2.5 * scaleFactor;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (item.tool === 'rect' && item.points.length >= 2) {
    const start = item.points[0];
    const end = item.points[item.points.length - 1];
    const x = Math.min(start.x, end.x) * width;
    const y = Math.min(start.y, end.y) * height;
    const w = Math.abs(end.x - start.x) * width;
    const h = Math.abs(end.y - start.y) * height;

    if (w > 1 || h > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = strokeWidth + 2.5 * scaleFactor;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();

      ctx.strokeRect(x, y, w, h);
    }
  } else if (item.tool === 'text' && item.text) {
    const p = item.points[0];
    const fontSize = Math.max(16, (item.size * 3.2 + 10) * scaleFactor);
    ctx.font = `900 ${Math.round(fontSize)}px "Space Grotesk", "Inter", sans-serif`;
    ctx.textBaseline = 'top';
    const tx = p.x * width;
    const ty = p.y * height;

    const metrics = ctx.measureText(item.text);
    const padX = 8 * scaleFactor;
    const padY = 4 * scaleFactor;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 10, 12, 0.82)';
    ctx.strokeStyle = item.color;
    ctx.lineWidth = Math.max(1.5, 2 * scaleFactor);
    const boxW = metrics.width + padX * 2;
    const boxH = fontSize + padY * 2;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(tx - padX, ty - padY, boxW, boxH, 8 * scaleFactor);
    } else {
      ctx.rect(tx - padX, ty - padY, boxW, boxH);
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = item.color;
    ctx.fillText(item.text, tx, ty);
  }

  ctx.restore();
};

export const renderAllAnnotations = (
  ctx: CanvasRenderingContext2D,
  items: AnnotationItem[],
  width: number,
  height: number,
  draftItem?: AnnotationItem | null
) => {
  ctx.clearRect(0, 0, width, height);
  for (const item of items) {
    drawAnnotationItem(ctx, item, width, height);
  }
  if (draftItem) {
    drawAnnotationItem(ctx, draftItem, width, height);
  }
};

export const isPointNearAnnotation = (
  item: AnnotationItem,
  pt: NormalizedPoint,
  threshold = 0.025
): boolean => {
  if (item.tool === 'text') {
    const p = item.points[0];
    if (!p) return false;
    return Math.abs(pt.x - p.x) < 0.09 && Math.abs(pt.y - p.y) < 0.05;
  }

  if (item.tool === 'circle' || item.tool === 'rect') {
    if (item.points.length < 2) return false;
    const a = item.points[0];
    const b = item.points[item.points.length - 1];
    const minX = Math.min(a.x, b.x) - threshold;
    const maxX = Math.max(a.x, b.x) + threshold;
    const minY = Math.min(a.y, b.y) - threshold;
    const maxY = Math.max(a.y, b.y) + threshold;
    return pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY;
  }

  if (item.tool === 'arrow' && item.points.length >= 2) {
    const a = item.points[0];
    const b = item.points[item.points.length - 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y) < threshold;
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    return Math.hypot(pt.x - projX, pt.y - projY) < threshold;
  }

  return item.points.some((p) => Math.hypot(pt.x - p.x, pt.y - p.y) < threshold);
};

export const downloadCanvasBlob = (canvas: HTMLCanvasElement, fileName: string): Promise<void> => {
  return new Promise((resolve) => {
    const trigger = (href: string, revokeUrl?: string) => {
      const link = document.createElement('a');
      link.download = `${fileName}.png`;
      link.href = href;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revokeUrl) {
        setTimeout(() => URL.revokeObjectURL(revokeUrl), 4000);
      }
      resolve();
    };

    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (blob) {
          const objUrl = URL.createObjectURL(blob);
          trigger(objUrl, objUrl);
        } else {
          trigger(canvas.toDataURL('image/png'));
        }
      }, 'image/png');
    } else {
      trigger(canvas.toDataURL('image/png'));
    }
  });
};
