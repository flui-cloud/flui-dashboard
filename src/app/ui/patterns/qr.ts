import { Component, effect, input, signal } from '@angular/core';
import { QrShape, qrShape } from './qr-shape';

/** The white around a code, in squares: a reader needs it to find the edges. */
const MARGIN = 2;
const HOLE = 7;

/** A text as a QR code. The library is loaded only when one is shown. */
@Component({
  selector: 'fl-qr',
  host: { class: 'fl-qr' },
  template: `
    @if (shape(); as s) {
      <svg [attr.viewBox]="box(s)" role="img" [attr.aria-label]="label()">
        <path class="fl-qr__dots" [attr.d]="s.dots" />
        @for (eye of s.eyes; track $index) {
          <rect
            class="fl-qr__ring"
            [attr.x]="eye[0] + 0.5"
            [attr.y]="eye[1] + 0.5"
            width="6"
            height="6"
            rx="1.9"
          />
          <rect
            class="fl-qr__eye"
            [attr.x]="eye[0] + 2"
            [attr.y]="eye[1] + 2"
            width="3"
            height="3"
            rx="1"
          />
        }
        @if (mark(); as src) {
          <image
            [attr.href]="src"
            [attr.x]="s.side / 2 - 2.75"
            [attr.y]="s.side / 2 - 2.75"
            width="5.5"
            height="5.5"
          />
        }
      </svg>
    }
  `,
})
export class FlQr {
  readonly text = input.required<string>();
  readonly label = input.required<string>();
  /** An image for the centre. The code then repeats itself more, to be read without what it covers. */
  readonly mark = input<string | null>(null);
  protected readonly shape = signal<QrShape | null>(null);

  constructor() {
    effect((onCleanup) => {
      const [text, marked] = [this.text(), !!this.mark()];
      let current = true;
      onCleanup(() => (current = false));
      this.shape.set(null);
      draw(text, marked)
        .then((shape) => current && this.shape.set(shape))
        .catch((error: unknown) => console.warn('The QR code could not be drawn', error));
    });
  }

  protected box({ side }: QrShape): string {
    return `${-MARGIN} ${-MARGIN} ${side + 2 * MARGIN} ${side + 2 * MARGIN}`;
  }
}

async function draw(text: string, marked: boolean): Promise<QrShape> {
  const lib = await import('qrcode');
  const qr = (lib as unknown as { default?: typeof lib }).default ?? lib;
  const { modules } = qr.create(text, { errorCorrectionLevel: marked ? 'H' : 'M' });
  return qrShape(modules.size, (x, y) => !!modules.get(y, x), marked ? HOLE : 0);
}
