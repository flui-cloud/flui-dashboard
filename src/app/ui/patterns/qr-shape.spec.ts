import { qrShape } from './qr-shape';

const pictured = (rows: string[]) => {
  const at = 8;
  return qrShape(21, (x, y) => rows[y - at]?.[x - at] === '#').dots;
};
const curves = (path: string) => (path.match(/a/g) ?? []).length;

describe('the shape of a QR code', () => {
  it('rounds a square on its own, and joins two that touch', () => {
    expect(curves(pictured(['#']))).toBe(4);
    expect(curves(pictured(['##']))).toBe(4);
    expect(curves(pictured(['##', '##']))).toBe(4);
    expect(curves(pictured(['#.', '.#']))).toBe(8);
  });

  it('covers the middle of every dark square, and of no other', () => {
    const side = 25;
    const dark = (x: number, y: number) => (x * 7 + y * 3) % 5 < 2;
    const path = new Path2D(qrShape(side, dark, 7).dots);
    const ink = document.createElement('canvas').getContext('2d')!;
    const inEye = (x: number, y: number) =>
      (x < 7 && (y < 7 || y >= side - 7)) || (x >= side - 7 && y < 7);
    const inHole = (n: number) => n >= 9 && n < 16;
    const wrong: string[] = [];
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const wanted = dark(x, y) && !inEye(x, y) && !(inHole(x) && inHole(y));
        if (ink.isPointInPath(path, x + 0.5, y + 0.5) !== wanted) wrong.push(`${x},${y}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('puts an eye in three corners', () => {
    expect(qrShape(29, () => false).eyes).toEqual([
      [0, 0],
      [22, 0],
      [0, 22],
    ]);
  });
});
