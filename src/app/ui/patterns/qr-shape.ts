/** The three squares a reader looks for are this wide, and drawn on their own. */
const EYE = 7;
const ROUND = 0.5;

export interface QrShape {
  readonly side: number;
  /** Every dark square but the eyes, as one path. */
  readonly dots: string;
  /** The top left corner of each eye. */
  readonly eyes: readonly (readonly [number, number])[];
}

type Dark = (x: number, y: number) => boolean;

/**
 * A QR code with soft corners. Squares that touch grow into one another and a
 * corner is rounded only where nothing touches it, so each square still covers
 * its middle, which is what a reader looks at. `hole` squares are left out in
 * the centre for a mark.
 */
export function qrShape(side: number, isDark: Dark, hole = 0): QrShape {
  const from = (side - hole) / 2;
  const inHole = (n: number) => n >= from && n < from + hole;
  const inEye = (x: number, y: number) =>
    (x < EYE && (y < EYE || y >= side - EYE)) || (x >= side - EYE && y < EYE);
  const drawn: Dark = (x, y) =>
    x >= 0 &&
    y >= 0 &&
    x < side &&
    y < side &&
    !inEye(x, y) &&
    !(hole > 0 && inHole(x) && inHole(y)) &&
    isDark(x, y);

  const parts: string[] = [];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) if (drawn(x, y)) parts.push(square(x, y, drawn));
  }
  return {
    side,
    dots: parts.join(''),
    eyes: [
      [0, 0],
      [side - EYE, 0],
      [0, side - EYE],
    ],
  };
}

function square(x: number, y: number, drawn: Dark): string {
  const [up, right, down, left] = [
    drawn(x, y - 1),
    drawn(x + 1, y),
    drawn(x, y + 1),
    drawn(x - 1, y),
  ];
  const turn = (sharp: boolean, dx: number, dy: number) =>
    sharp ? '' : `a${ROUND} ${ROUND} 0 0 1 ${dx} ${dy}`;
  const r = (sharp: boolean) => (sharp ? 0 : ROUND);
  const [tl, tr, br, bl] = [up || left, up || right, down || right, down || left];
  return [
    `M${x + r(tl)} ${y}`,
    `H${x + 1 - r(tr)}`,
    turn(tr, ROUND, ROUND),
    `V${y + 1 - r(br)}`,
    turn(br, -ROUND, ROUND),
    `H${x + r(bl)}`,
    turn(bl, -ROUND, -ROUND),
    `V${y + r(tl)}`,
    turn(tl, ROUND, -ROUND),
    'z',
  ].join('');
}
