import { IntroSection } from './introduction.model';

interface At {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** A shape keeps its `id` from one step to the next when it is the same thing, so it grows instead of blinking. */
export type IntroShape =
  | (At & {
      readonly is: 'light';
      readonly tall: number;
      readonly wide: number;
      readonly name?: string;
      readonly note?: string;
      readonly state?: 'dim' | 'hurt';
    })
  | (At & {
      readonly is: 'block';
      readonly tall: number;
      readonly wide: number;
      readonly name?: string;
      readonly note?: string;
      readonly state?: 'off' | 'busy' | 'hidden' | 'late';
    })
  | (At & { readonly is: 'ground'; readonly wide: number; readonly deep: number })
  | (At & {
      readonly is: 'floors';
      readonly wide: number;
      readonly each: number;
      readonly arriving: boolean;
      readonly name: string;
      readonly note: string;
    })
  | (At & { readonly is: 'agent'; readonly name: string })
  | (At & { readonly is: 'spark'; readonly tall: number; readonly delay: number })
  | { readonly is: 'path'; readonly id: string; readonly d: string }
  | {
      readonly is: 'bead';
      readonly id: string;
      readonly d: string;
      readonly asks?: boolean;
      readonly delay?: number;
    };

type Scene = (step: number, wide: boolean) => IntroShape[];
type Light = Extract<IntroShape, { is: 'light' }>;
type Block = Extract<IntroShape, { is: 'block' }>;

const light = (
  id: string,
  [x, y]: readonly [number, number],
  tall: number,
  wide: number,
  more: Partial<Light> = {},
): Light => ({ is: 'light', id, x, y, tall, wide, name: id, ...more });

const block = (
  id: string,
  [x, y]: readonly [number, number],
  wide: number,
  tall: number,
  more: Partial<Block> = {},
): Block => ({ is: 'block', id, x, y, wide, tall, name: id, ...more });

const path = (id: string, d: string): IntroShape => ({ is: 'path', id, d });
const bead = (id: string, d: string, delay = 0): IntroShape => ({ is: 'bead', id, d, delay });

const workspaces: Scene = (step, wide) => {
  const state = ([undefined, 'busy', 'off'] as const)[step];
  const mine = block(
    'My Workspace',
    wide ? [590, 470] : [82, 306],
    wide ? 34 : 28,
    step === 2 ? (wide ? 20 : 16) : wide ? 210 : 120,
    { note: ['On', 'Working', 'Off, files kept'][step], state },
  );
  const dim = { state: 'dim' } as const;
  return wide
    ? [
        path('a', 'M590 470Q720 400 905 404'),
        path('b', 'M590 470Q690 370 770 362'),
        light('Your servers', [905, 404], 84, 22, dim),
        light('other', [770, 362], 58, 17, { ...dim, name: undefined }),
        mine,
      ]
    : [
        path('a', 'M82 306Q190 268 318 266'),
        light('Your servers', [318, 266], 62, 15, dim),
        light('other', [236, 240], 44, 12, { ...dim, name: undefined }),
        mine,
      ];
};

const operators: Scene = (step, wide) => {
  const hurt = step === 1;
  const api = { state: hurt ? 'hurt' : undefined } as const;
  return wide
    ? [
        light('shop-web', [566, 440], 170, 24),
        light('checkout-api', [748, 474], hurt ? 30 : 230, 30, api),
        light('docs', [930, 440], 120, 22, { state: 'dim' }),
      ]
    : [
        light('shop-web', [62, 268], 92, 16),
        light('checkout-api', [196, 306], hurt ? 20 : 128, 22, api),
        light('docs', [330, 268], 70, 14, { state: 'dim' }),
      ];
};

const agents: Scene = (step, wide) => {
  const way = wide ? 'M556 452Q610 350 700 436' : 'M62 292Q110 226 176 290';
  const shapes: IntroShape[] = wide
    ? [
        { is: 'ground', id: 'flui', x: 806, y: 436, wide: 200, deep: 66 },
        path('way', way),
        light('Applications', [700, 436], 160, 26, { note: 'Change' }),
        light('Backups', [822, 420], 88, 20, { note: 'See' }),
        light('Mail', [928, 440], 8, 18, { note: 'None', state: 'dim' }),
        { is: 'agent', id: 'agent', x: 548, y: 420, name: 'AI agent' },
      ]
    : [
        { is: 'ground', id: 'flui', x: 252, y: 286, wide: 126, deep: 42 },
        path('way', way),
        light('Applications', [176, 290], 112, 17),
        light('Backups', [262, 280], 60, 13),
        light('Mail', [334, 290], 6, 12, { state: 'dim' }),
        { is: 'agent', id: 'agent', x: 56, y: 270, name: 'AI agent' },
      ];
  if (step === 1) shapes.push({ is: 'bead', id: 'asks', d: way, asks: true });
  return shapes;
};

const applications: Scene = (step, wide) => {
  if (step === 0) {
    const from: readonly (readonly [number, number, string])[] = wide
      ? [
          [570, 404, 'Repository'],
          [694, 374, 'Docker image'],
          [828, 374, 'Template'],
          [956, 404, 'App catalog'],
        ]
      : [
          [66, 268, 'Repository'],
          [156, 246, 'Image'],
          [246, 246, 'Template'],
          [334, 268, 'App catalog'],
        ];
    const [tall, low, round] = wide ? [132, 52, 18] : [84, 34, 12];
    return [
      path('in', wide ? 'M570 404Q600 500 764 496' : 'M66 268Q90 330 196 330'),
      ...from.map(([x, y, name], n) =>
        light(name, [x, y], n ? low : tall, round, { state: n ? 'dim' : undefined }),
      ),
      {
        is: 'ground',
        id: 'place',
        ...(wide ? { x: 764, y: 496, wide: 58, deep: 18 } : { x: 196, y: 330, wide: 40, deep: 13 }),
      },
    ];
  }
  const app: IntroShape = {
    is: 'floors',
    id: 'app',
    ...(wide ? { x: 600, y: 466, wide: 46, each: 29 } : { x: 76, y: 304, wide: 30, each: 18 }),
    arriving: step === 1,
    name: 'shop-web',
    note: step === 1 ? 'Starting' : 'Running',
  };
  if (step === 1) return [app];
  const visits = wide
    ? ['M990 500Q800 390 600 452', 'M1010 396Q820 300 600 440', 'M860 540Q740 480 600 462']
    : ['M330 330Q210 260 76 296', 'M372 262Q230 210 76 290'];
  return [
    ...visits.map((d, n) => path(`visit ${n}`, d)),
    app,
    ...visits.map((d, n) => bead(`visitor ${n}`, d, -0.9 * n)),
  ];
};

const data: Scene = (step, wide) => {
  const at = wide
    ? ({
        app: [570, 450],
        db: [740, 478],
        files: [850, 414],
        cache: [958, 456],
        back: [900, 474],
      } as const)
    : ({
        app: [62, 292],
        db: [176, 306],
        files: [262, 262],
        cache: [334, 300],
        back: [290, 306],
      } as const);
  const [w, h] = wide ? [38, 104] : [25, 64];
  const [small, low, lower] = wide ? [28, 78, 66] : [18, 46, 40];
  const app = (state?: 'dim') =>
    light('checkout-api', at.app, wide ? 150 : 92, wide ? 22 : 14, { state });
  if (step === 0) {
    return [
      app('dim'),
      block('files', at.files, small, low, { name: 'Garage', note: 'files' }),
      block('db', at.db, w, h, { name: 'PostgreSQL', note: 'orders' }),
      block('cache', at.cache, small, lower, { name: 'Redis', note: 'carts' }),
    ];
  }
  if (step === 1) {
    const link = wide ? 'M570 450Q650 512 740 478' : 'M62 292Q120 332 176 306';
    return [
      path('link', link),
      app(),
      block('db', at.db, w, h, { name: 'shop-db', note: 'PostgreSQL', state: 'busy' }),
      bead('one', link),
      bead('two', link, -1.3),
    ];
  }
  return [
    path('back', wide ? 'M740 478Q820 530 900 474' : 'M176 306Q232 340 290 306'),
    block('db', at.db, w, h, { name: 'shop-db', note: 'now' }),
    block('restored', at.back, w, h, { name: 'shop-db-1241', note: 'at 12:41', state: 'late' }),
  ];
};

const clusters: Scene = (step, wide) => {
  const places: readonly (readonly [number, number, number])[] = wide
    ? [
        [640, 426, 34],
        [776, 462, 38],
        [914, 426, 34],
      ]
    : [
        [92, 262, 24],
        [196, 280, 26],
        [302, 262, 24],
      ];
  const up = wide ? 112 : 64;
  const [a, b, c] = places;
  const between = (p: (typeof places)[number], q: (typeof places)[number]) =>
    `M${p[0]} ${p[1]}Q${(p[0] + q[0]) / 2} ${b[1] + 4} ${q[0]} ${q[1]}`;
  const notes = [step ? 'shop-web, checkout-api' : '', step ? 'checkout-api' : '', 'ready'];
  const server = (n: number, on: boolean): IntroShape =>
    block(`Server ${n + 1}`, [places[n][0], places[n][1]], places[n][2], on ? up : 10, {
      note: on ? notes[n] : '',
      state: on ? undefined : n === 2 ? 'hidden' : 'off',
    });
  const shapes: IntroShape[] = [
    {
      is: 'ground',
      id: 'net',
      ...(wide ? { x: 776, y: 440, wide: 226, deep: 80 } : { x: 196, y: 268, wide: 180, deep: 50 }),
    },
    path('first', between(a, b)),
    server(0, step > 0),
    server(1, step > 0),
    server(2, step === 2),
  ];
  if (step === 2) shapes.push(path('second', between(b, c)));
  if (step) {
    places.slice(0, 2).forEach(([x, y], n) =>
      shapes.push({
        is: 'spark',
        id: `app ${n}`,
        x,
        y: y - up,
        tall: wide ? 40 : 26,
        delay: 1 + 0.6 * n,
      }),
    );
  }
  return shapes;
};

export const INTRO_SCENES: Record<IntroSection, Scene> = {
  workspaces,
  operators,
  agents,
  applications,
  data,
  clusters,
};

/** Where the panel stands above each picture, in the picture's own pixels. */
type Place = { readonly left: number; readonly top: number; readonly width: number };
export const INTRO_PANELS: Record<
  IntroSection,
  { wide: readonly Place[]; narrow: readonly Place[] }
> = {
  workspaces: {
    wide: [
      { left: 674, top: 120, width: 346 },
      { left: 674, top: 74, width: 346 },
      { left: 674, top: 226, width: 320 },
    ],
    narrow: [
      { left: 20, top: 8, width: 353 },
      { left: 128, top: 0, width: 249 },
      { left: 128, top: 70, width: 249 },
    ],
  },
  operators: {
    wide: [
      { left: 560, top: 78, width: 420 },
      { left: 560, top: 100, width: 330 },
      { left: 560, top: 84, width: 330 },
    ],
    narrow: [
      { left: 20, top: 0, width: 353 },
      { left: 20, top: 20, width: 353 },
      { left: 20, top: 20, width: 353 },
    ],
  },
  agents: {
    wide: [
      { left: 600, top: 78, width: 410 },
      { left: 600, top: 92, width: 350 },
      { left: 600, top: 78, width: 370 },
    ],
    narrow: [
      { left: 20, top: 0, width: 353 },
      { left: 20, top: 10, width: 353 },
      { left: 20, top: 0, width: 353 },
    ],
  },
  applications: {
    wide: [
      { left: 640, top: 78, width: 372 },
      { left: 690, top: 92, width: 310 },
      { left: 690, top: 88, width: 322 },
    ],
    narrow: [
      { left: 20, top: 0, width: 353 },
      { left: 150, top: 0, width: 223 },
      { left: 128, top: 0, width: 249 },
    ],
  },
  data: {
    wide: [
      { left: 640, top: 70, width: 360 },
      { left: 680, top: 84, width: 310 },
      { left: 680, top: 96, width: 310 },
    ],
    narrow: [
      { left: 20, top: 0, width: 353 },
      { left: 90, top: 0, width: 283 },
      { left: 60, top: 12, width: 313 },
    ],
  },
  clusters: {
    wide: [
      { left: 620, top: 78, width: 392 },
      { left: 640, top: 84, width: 320 },
      { left: 640, top: 92, width: 320 },
    ],
    narrow: [
      { left: 20, top: 0, width: 353 },
      { left: 20, top: 0, width: 353 },
      { left: 20, top: 14, width: 353 },
    ],
  },
};
