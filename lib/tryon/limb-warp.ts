import { clamp, type LimbFit, type Point } from "./fit";

const columns = 14;
const rows = 18;

export function drawJointedGarment(
  brush: CanvasRenderingContext2D, image: CanvasImageSource, fit: LimbFit,
  anchor: Point, frame: { width: number; height: number }, aspect: number,
) {
  const { base, artwork } = fit;
  const width = frame.width * base.scale / 100;
  const height = width * aspect * base.stretch;
  const angle = base.rotation * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const matrix = brush.getTransform();
  const cover = .95 / Math.max(1, Math.min(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)));

  const offsets = fit.target.map((chain, side) => chain.map((joint, index) => {
    const x = frame.width * (joint.x - base.x) / 100;
    const y = frame.height * (joint.y - base.y) / 100;
    const source = artwork.chains[side][index];
    return {
      x: clamp((x * cos + y * sin) / width + anchor.x - source.x, -.27, .27),
      y: clamp((-x * sin + y * cos) / height + anchor.y - source.y, -.17, .17),
    };
  }));

  const grid = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (_, col) => {
    const x = col / columns;
    const y = row / rows;
    const side = x < .5 ? 0 : 1;
    const [start, bend, end] = artwork.chains[side];
    const lower = y >= bend.y;
    const first = lower ? bend : start;
    const second = lower ? end : bend;
    const portion = clamp((y - first.y) / Math.max(.01, second.y - first.y), 0, 1);
    const [from, to] = lower ? [offsets[side][1], offsets[side][2]] : [offsets[side][0], offsets[side][1]];
    const fromWaist = clamp((y - start.y) / (artwork.kind === "legs" ? .24 : .27), 0, 1);
    const fromCenter = artwork.kind === "legs" ? clamp(Math.abs(x - .5) / .085, 0, 1)
      : clamp((Math.abs(x - .5) - .22) / .16, 0, 1);
    const factor = fromWaist * fromCenter;
    return {
      x: x + (from.x + portion * (to.x - from.x)) * factor,
      y: y + (from.y + portion * (to.y - from.y)) * factor,
    };
  }));

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col / columns;
      const y = row / rows;
      const top = grid[row];
      const bottom = grid[row + 1];
      drawTriangle(top[col], top[col + 1], bottom[col], x, y, 1);
      drawTriangle(bottom[col + 1], bottom[col], top[col + 1], x + 1 / columns, y + 1 / rows, -1);
    }
  }

  function drawTriangle(a: Point, b: Point, c: Point, x: number, y: number, direction: number) {
    const center = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
    const expand = (point: Point) => {
      const horizontal = point.x - center.x;
      const vertical = point.y - center.y;
      const distance = Math.max(.001, Math.hypot(horizontal, vertical));
      return { x: point.x + cover * horizontal / distance, y: point.y + cover * vertical / distance };
    };
    const p = expand(a);
    const q = expand(b);
    const r = expand(c);
    brush.save();
    brush.beginPath();
    brush.moveTo(p.x, p.y);
    brush.lineTo(q.x, q.y);
    brush.lineTo(r.x, r.y);
    brush.closePath();
    brush.clip();
    const m11 = (b.x - a.x) * columns * direction;
    const m12 = (b.y - a.y) * columns * direction;
    const m21 = (c.x - a.x) * rows * direction;
    const m22 = (c.y - a.y) * rows * direction;
    brush.transform(m11, m12, m21, m22, a.x - m11 * x - m21 * y, a.y - m12 * x - m22 * y);
    brush.drawImage(image, 0, 0, 1, 1);
    brush.restore();
  }
}
