import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SCALE = 4; // 24x24 pixel grid -> 96x96 sharp pixel-art per frame
const FRAME_W = 24;
const FRAME_H = 24;

// Pure Node RGBA PNG encoder (no native binary deps)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function hexToRgba(hex) {
  if (!hex) return [0, 0, 0, 0];
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : 255;
  return [r, g, b, a];
}

function buildSpriteSheet(frames, palette, outPath) {
  const numFrames = frames.length;
  const sheetW = numFrames * FRAME_W * SCALE;
  const sheetH = FRAME_H * SCALE;
  const rgba = Buffer.alloc(sheetW * sheetH * 4, 0);

  for (let f = 0; f < numFrames; f++) {
    const grid = frames[f];
    for (let py = 0; py < FRAME_H; py++) {
      const row = grid[py] || '';
      for (let px = 0; px < FRAME_W; px++) {
        const ch = row[px] || '.';
        if (ch === '.' || ch === ' ') continue;
        const color = hexToRgba(palette[ch]);
        if (!color[3]) continue;

        for (let sy = 0; sy < SCALE; sy++) {
          for (let sx = 0; sx < SCALE; sx++) {
            const x = f * FRAME_W * SCALE + px * SCALE + sx;
            const y = py * SCALE + sy;
            const idx = (y * sheetW + x) * 4;
            rgba[idx] = color[0];
            rgba[idx + 1] = color[1];
            rgba[idx + 2] = color[2];
            rgba[idx + 3] = color[3];
          }
        }
      }
    }
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, encodePng(sheetW, sheetH, rgba));
}

// =========================================================================
// 1. Straw-Hat Captain (Luffy) - 6 frames: Walk 1..4, Inspect 1, Inspect 2
// =========================================================================
const LUFFY_PALETTE = {
  K: '#0B1020', // outline
  Y: '#FACC15', // straw hat gold
  L: '#FEF08A', // hat highlight
  R: '#EF4444', // hat ribbon & red vest
  D: '#BE123C', // vest shadow
  S: '#FDE2C8', // skin
  C: '#F472B6', // blush / scar tint
  H: '#111827', // black hair
  B: '#2563EB', // blue shorts
  N: '#1D4ED8', // darker shorts
  O: '#D97706', // sandals / belt / glass handle
  G: '#22D3EE', // magnifying glass cyan rim
  Q: '#BAE6FDAA', // glass translucent tint
  W: '#FFFFFF'  // shine
};

// Base upper-body helper to ensure crisp consistency across walk/inspect frames
function makeLuffyFrame({
  bobY = 0,
  torsoLines,
  legLines,
  hatShiftX = 0,
  extraOverlay
}) {
  const base = Array.from({ length: 24 }, () => '.'.repeat(24).split(''));
  const paint = (y, rowStr) => {
    if (y < 0 || y >= 24) return;
    for (let x = 0; x < 24; x++) {
      const c = rowStr[x];
      if (c && c !== '.') base[y][x] = c;
    }
  };

  // Straw hat + head (shift cleanly by bobY)
  const head = [
    '.......KKKKKKKKK........',
    '......KYYYYLLYYYK.......',
    '.....KYYYYYYYYYYYK......',
    '.....KRRRRRRRRRRRK......',
    '..KKKKYYYYYYYYYYYKKKK...',
    '.KYYYYKKKKKKKKKKKYYYYK..',
    '..KKKKHHHHHHHHHHHKKKK...',
    '.....KHHKHHKHHKHHK......',
    '.....KHSSSSSSSSSHK......',
    '.....KSSKSSSSSKSSK......',
    '.....KSSKSSSSSKSSK......',
    '......KSCSSSSSSCK.......',
    '......KSSSWWWSSSK.......',
    '.......KKKKKKKKK........'
  ];

  head.forEach((line, idx) => {
    const shifted =
      hatShiftX === 0
        ? line
        : hatShiftX > 0
        ? '.'.repeat(hatShiftX) + line.slice(0, 24 - hatShiftX)
        : line.slice(-hatShiftX) + '.'.repeat(-hatShiftX);
    paint(idx + bobY, shifted);
  });

  torsoLines.forEach((line, idx) => paint(14 + bobY + idx, line));
  legLines.forEach((line, idx) => paint(19 + bobY + idx, line));

  if (extraOverlay) {
    for (const [x, y, ch] of extraOverlay) {
      if (x >= 0 && x < 24 && y >= 0 && y < 24) base[y][x] = ch;
    }
  }

  return base.map((r) => r.join(''));
}

const LUFFY_FRAMES = [
  // Frame 0: Walk stride left-forward
  makeLuffyFrame({
    bobY: 0,
    torsoLines: [
      '......KRRRRSSRRK........',
      '.....KSRRRRSSRRRK.......',
      '.....KSRRDDRRDRRSK......',
      '......KRRRRRRRRK........',
      '.......KOOOOOOK.........'
    ],
    legLines: [
      '......KBBBBKBBBBK.......',
      '.....KBBBBK..KBBBK......',
      '....KSSSK......KSSK.....',
      '....KOOOK......KOOOK....',
      '........................'
    ]
  }),
  // Frame 1: Walk contact / bounce up
  makeLuffyFrame({
    bobY: -1,
    torsoLines: [
      '......KRRRRSSRRK........',
      '......KRRRRSSRRK........',
      '......KRRDDRRDRK........',
      '......KRRRRRRRRK........',
      '.......KOOOOOOK.........'
    ],
    legLines: [
      '.......KBBBBBBBBK.......',
      '.......KBBBKBBBBK.......',
      '.......KSSSKKSSSK.......',
      '.......KOOOKKOOOK.......',
      '........................'
    ]
  }),
  // Frame 2: Walk stride right-forward
  makeLuffyFrame({
    bobY: 0,
    torsoLines: [
      '......KRRRRSSRRK........',
      '.....KRRRRSSRRRRSK......',
      '......KDRRDDRRRRK.......',
      '......KRRRRRRRRK........',
      '.......KOOOOOOK.........'
    ],
    legLines: [
      '......KBBBBKBBBBK.......',
      '......KBBBK..KBBBBK.....',
      '.....KSSK......KSSSK....',
      '.....KOOOK.....KOOOK....',
      '........................'
    ]
  }),
  // Frame 3: Walk passing bounce up
  makeLuffyFrame({
    bobY: -1,
    torsoLines: [
      '......KRRRRSSRRK........',
      '......KRRRRSSRRK........',
      '......KRRDDRRDRK........',
      '......KRRRRRRRRK........',
      '.......KOOOOOOK.........'
    ],
    legLines: [
      '.......KBBBBBBBBK.......',
      '.......KBBBKBBBBK.......',
      '.......KSSSKKSSSK.......',
      '.......KOOOKKOOOK.......',
      '........................'
    ]
  }),
  // Frame 4: Inspecting forward with glowing Magnifying Glass!
  makeLuffyFrame({
    bobY: 0,
    torsoLines: [
      '......KRRRRSSRRK..KKKK..',
      '.....KSRRRRSSRRRKGGGGGK.',
      '......KRRDDRRRRKSGQQWGK.',
      '......KRRRRRRRRKOGQQQGK.',
      '.......KOOOOOOK..KKKKK..'
    ],
    legLines: [
      '......KBBBBKBBBBK.......',
      '......KBBBK..KBBBK......',
      '......KSSK....KSSK......',
      '......KOOOK..KOOOK......',
      '........................'
    ],
    extraOverlay: [
      [16, 18, 'O'],
      [15, 19, 'O']
    ]
  }),
  // Frame 5: Inspecting raised + lens glint
  makeLuffyFrame({
    bobY: -1,
    torsoLines: [
      '......KRRRRSSRRK.KKKKK..',
      '.....KSRRRRSSRRRKGQWWGK.',
      '......KRRDDRRRRKSGQQQGK.',
      '......KRRRRRRRRKOGGGGGK.',
      '.......KOOOOOOK...KKKK..'
    ],
    legLines: [
      '......KBBBBKBBBBK.......',
      '......KBBBK..KBBBK......',
      '......KSSK....KSSK......',
      '......KOOOK..KOOOK......',
      '........................'
    ],
    extraOverlay: [
      [16, 17, 'O'],
      [15, 18, 'O']
    ]
  })
];

// =========================================================================
// 2. Cute Tanuki / Reindeer Mascot (Chopper-inspired) - 6 frames
// =========================================================================
const CHOPPER_PALETTE = {
  K: '#0B1020', // outline
  P: '#F472B6', // pink hat
  M: '#EC4899', // hat shade
  C: '#38BDF8', // sky-blue helmet cap bottom / ribbon
  W: '#FFFFFF', // cross mark & eye shine
  A: '#78350F', // dark brown antlers
  F: '#D97706', // warm tan fur
  N: '#FDE68A', // muzzle / light fur
  R: '#EF4444', // pink-red outfit shirt
  B: '#3B82F6'  // backpack blue
};

function makeChopperFrame({ bobY = 0, legLines, sitting = false, eyesClosed = false }) {
  const base = Array.from({ length: 24 }, () => '.'.repeat(24).split(''));
  const paint = (y, rowStr) => {
    if (y < 0 || y >= 24) return;
    for (let x = 0; x < 24; x++) {
      const c = rowStr[x];
      if (c && c !== '.') base[y][x] = c;
    }
  };

  const eyeRow = eyesClosed
    ? '......KFFKKFFKKFFK......'
    : '......KFFKWFFKWFFK......';

  const head = [
    '........................',
    '..KK...............KK...',
    '..KAKK..KKKKKKK..KKAK...',
    '...KAAKKPPPPPPPKKAAK....',
    '....KKPPPPWWPPPPPKK.....',
    '.....KPPPWWWWPPPPK......',
    '.....KPPPPWWPPPPPK......',
    '.....KCCCCCCCCCCCK......',
    '......KFFFFFFFFFK.......',
    eyeRow,
    '......KFFNNNNNFFK.......',
    '......KFFNNKNNFFK.......',
    '.......KKKKKKKKK........'
  ];

  const offset = sitting ? 2 : bobY;
  head.forEach((l, i) => paint(i + offset, l));

  const torso = [
    '.....KBBKRRRRRK.........',
    '.....KBBKRRRRRK.........',
    '......KKKRRRRRK.........',
    '.......KFFFFFFK.........'
  ];
  torso.forEach((l, i) => paint(13 + offset + i, l));
  legLines.forEach((l, i) => paint((sitting ? 19 : 17 + bobY) + i, l));

  return base.map((r) => r.join(''));
}

const CHOPPER_FRAMES = [
  // Frame 0-3: Bouncy trot
  makeChopperFrame({
    bobY: 0,
    legLines: ['......KFFK..KFFK........', '.....KAAK....KAAK.......', '........................']
  }),
  makeChopperFrame({
    bobY: -1,
    legLines: ['.......KFFKKFFK.........', '.......KAAKKAAK.........', '........................']
  }),
  makeChopperFrame({
    bobY: 0,
    legLines: ['.......KFFK.KFFK........', '......KAAK...KAAK.......', '........................']
  }),
  makeChopperFrame({
    bobY: -1,
    legLines: ['.......KFFKKFFK.........', '.......KAAKKAAK.........', '........................']
  }),
  // Frame 4: Sitting upright calmly
  makeChopperFrame({
    sitting: true,
    eyesClosed: false,
    legLines: ['.....KFFKKKKKFFK........', '.....KAAK...KAAK........', '........................']
  }),
  // Frame 5: Sitting happy blink
  makeChopperFrame({
    sitting: true,
    eyesClosed: true,
    legLines: ['.....KFFKKKKKFFK........', '.....KAAK...KAAK........', '........................']
  })
];

// =========================================================================
// 3. NimePulse Cat-Ear Mascot - 6 frames: Sprint 1..4, Cheer 1, Cheer 2
// =========================================================================
const PULSE_PALETTE = {
  K: '#0B1020', // outline
  C: '#22D3EE', // cyan headphone ear
  M: '#F43F5E', // rose headphone ear / hoodie trim
  I: '#818CF8', // indigo hair
  V: '#6366F1', // violet hoodie
  S: '#FFE4D6', // face/skin
  B: '#FB7185', // rosy cheek
  W: '#FFFFFF', // highlights
  E: '#1E1B4B', // deep eyes
  D: '#0F172A'  // boots
};

function makePulseFrame({ bobY = 0, torso, legs }) {
  const base = Array.from({ length: 24 }, () => '.'.repeat(24).split(''));
  const paint = (y, rowStr) => {
    if (y < 0 || y >= 24) return;
    for (let x = 0; x < 24; x++) {
      const c = rowStr[x];
      if (c && c !== '.') base[y][x] = c;
    }
  };
  const head = [
    '...KK.............KK....',
    '..KMK..KKKKKKKKK..KCK...',
    '..KMMKKIIIIIIIIIKKCCK...',
    '...KKIIIIIIIIIIIIIKK....',
    '....KIIKIIIIIIIKIIK.....',
    '...KMIIISSSSSSSIIICK....',
    '...KMISSESSSSSESSICK....',
    '...KMMSSBSSSSSBSSCCK....',
    '....KISSSSWWWSSSSIK.....',
    '.....KSSSSSSSSSSSK......',
    '......KKKKKKKKKKK.......'
  ];
  head.forEach((l, i) => paint(i + 2 + bobY, l));
  torso.forEach((l, i) => paint(13 + bobY + i, l));
  legs.forEach((l, i) => paint(18 + bobY + i, l));
  return base.map((r) => r.join(''));
}

const PULSE_FRAMES = [
  makePulseFrame({
    bobY: 0,
    torso: ['.....KMVVVVVVVMK........', '....KSVVVVVVVVVSK.......', '.....KVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['.....KSSK...KSSK........', '....KDDDK...KDDDK.......', '........................']
  }),
  makePulseFrame({
    bobY: -1,
    torso: ['.....KMVVVVVVVMK........', '.....KVVVVVVVVVK........', '.....KVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['.......KSSKKSSK.........', '.......KDDDKDDDK........', '........................']
  }),
  makePulseFrame({
    bobY: 0,
    torso: ['.....KMVVVVVVVMK........', '....KVVVVVVVVVVSK.......', '....KSVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['......KSSK..KSSK........', '.....KDDDK...KDDDK......', '........................']
  }),
  makePulseFrame({
    bobY: -1,
    torso: ['.....KMVVVVVVVMK........', '.....KVVVVVVVVVK........', '.....KVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['.......KSSKKSSK.........', '.......KDDDKDDDK........', '........................']
  }),
  // Frame 4: Cheer arms up!
  makePulseFrame({
    bobY: -1,
    torso: ['...KSKMVVVVVVVMKSK......', '....KSVVVVVVVVVSK.......', '.....KVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['......KSSK..KSSK........', '......KDDK..KDDK........', '........................']
  }),
  // Frame 5: Cheer hop higher!
  makePulseFrame({
    bobY: -2,
    torso: ['...KSKMVVVVVVVMKSK......', '....KSVVVVVVVVVSK.......', '.....KVVVVVVVVVK........', '......KMMMMMMMK.........', '.......KVVVVVK..........'],
    legs: ['.....KSSK....KSSK.......', '.....KDDK....KDDK.......', '........................']
  })
];

buildSpriteSheet(LUFFY_FRAMES, LUFFY_PALETTE, path.resolve('public/sprites/luffy-sprite.png'));
buildSpriteSheet(CHOPPER_FRAMES, CHOPPER_PALETTE, path.resolve('public/sprites/chopper-sprite.png'));
buildSpriteSheet(PULSE_FRAMES, PULSE_PALETTE, path.resolve('public/sprites/pulse-sprite.png'));
console.log('Generated 3 multi-frame pixel-art sprite sheets cleanly in public/sprites/.');
