// Two published repos in progress.json schema 2 (per cart: the ROM size, then code, data, blobs and the header block with
// its parsed fields, and functions), and each version's map as its own docs/map-<version>.json (schema 1). In a map file
// every byte of the ROM is one class.
//
// Game one, us, ROM 0x20000 (131,072 B):
//   0x0000-0x1000 platform (4,096)        0x1000-0x1100 func_80000400, exact (256)     0x1100-0x1200 data (256)
//   0x3F00-0x4100 step, 87.5 % (512, over two rows)                                0x8000-0x9000 blob tex_a (4,096)
//   0x9000-0x9800 blob snd_a (2,048)
//   0xC000-0xC080 blob over, 0xC040-0xC080 of it is func_80000900 (0 %, 64): code wins, blob keeps 64
const header = (bytes, id, version) => ({
  bytes, pi: { release: 3, page_size: 7, pulse_width: 0x12, latency: 0x40 }, clock_rate: 15, entry_point: 0x80000400, release: '2.0K',
  crc1: 0x12345678, crc2: 0x9abcdef0, name: 'Example Game', game_id: id, country: 'North America', version,
});

const bytes = (exact, fuzzy, total) => ({ exact, fuzzy, total });
const code = (exact, fuzzy, total) => ({ ...bytes(exact, fuzzy, total), packed: bytes(0, 0, 0) });
const data = (exact, fuzzy, total) => ({ ...bytes(exact, fuzzy, total), packed: { exact: 0, total: 0 } });

export const progress = {
  schema: 2,
  carts: [
    {
      id: 'NXXP', cartridge_id: 'NUS-NXXP-0', version: 'eu', rom_size: 65536,
      code: code(256, 0, 256), data: data(0, 0, 0), packed_rom: bytes(0, 0, 0), functions: bytes(1, 0, 1),
      blobs: { decoded: 0, estimate: 0, total: 0 }, header: header(4096, 'NXXP', 0), container: { total: 4096 },
    },
    {
      id: 'NXXE', cartridge_id: 'NUS-NXXE-1', version: 'us', rom_size: 131072,
      code: code(256, 128, 832), data: data(256, 0, 256), packed_rom: bytes(0, 0, 0), functions: bytes(2, 1, 3),
      blobs: { decoded: 4096, estimate: 0, total: 6208 }, header: header(4096, 'NXXE', 1), container: { total: 2048 },
    },
  ],
};

export const maps = {
  us: {
    schema: 1,
    version: 'us',
    rom_size: 131072,
    fns: [
      ['func_80000400', 0x1000, 256, 100, 'src/a.c', 3],
      ['step', 0x3f00, 512, 87.5, 'src/a.c', 40],
      ['func_80000900', 0xc040, 64, 0, null, null],
    ],
    blobs: [
      ['tex_a', 0x8000, 4096, 'texture'],
      ['snd_a', 0x9000, 2048, 'sound'],
      ['over', 0xc000, 128, 'model'],
    ],
    spans: { data: [[0x1100, 0x1200]], platform: [[0, 0x1000]] },
  },
  eu: {
    schema: 1,
    version: 'eu',
    rom_size: 65536,
    fns: [['func_80000400', 0x1000, 256, 100, 'src/a.c', 3]],
    blobs: [],
    spans: { data: [], platform: [[0, 0x1000]] },
  },
};

// Game two has no blob evidence: its blobs row is 0 of 0 and the rest of the ROM is not covered.
export const progressTwo = {
  schema: 2,
  carts: [
    {
      id: 'NBTE', cartridge_id: 'NUS-NBTE-0', version: 'us', rom_size: 65536,
      code: code(128, 0, 192), data: data(64, 0, 64), packed_rom: bytes(0, 0, 0), functions: bytes(2, 0, 3),
      blobs: { decoded: 0, estimate: 0, total: 0 }, header: header(4096, 'NBTE', 0), container: { total: 4096 },
    },
  ],
};

export const mapTwo = {
  schema: 1,
  version: 'us',
  rom_size: 65536,
  fns: [['alpha', 0x1000, 128, 100, 'src/t.c', 1], ['beta', 0x1080, 64, 0, null, null]],
  blobs: [],
  spans: { data: [[0x1200, 0x1240]], platform: [[0, 0x1000]] },
};

// A whole disc as the one cart: ELF header fields and no pi, crc or clock rate, two programs, and code, data, blobs and
// container adding up to its 1,000 sectors of 2,352 bytes.
export const progressDisc = {
  schema: 2,
  carts: [
    {
      id: 'SLUS-20090', version: 'us', kind: 'disc', rom_size: 2352000,
      code: code(100, 0, 1000), data: data(10, 0, 500), packed_rom: bytes(0, 0, 0), functions: bytes(2, 0, 20),
      blobs: { decoded: 0, estimate: 0, total: 2000 },
      disc: { media: 'cd', sector: 2352, sectors: 1000 },
      programs: [
        { path: 'SLUS_200.90', processor: 'r5900', size: 2000, code: 900, data: 400, container: 700 },
        { path: 'MODULES/PADMAN.IRX', processor: 'r3000', size: 300, code: 100, data: 100, container: 100 },
      ],
      container: { total: 2348500, image: 2348400, alignment: { code: 100, data: 0 }, slack: { code: 0, data: 0 }, kinds: { filler: 2000000, programs: 348400 } },
      header: { kind: 'elf', bytes: 1024, entry_point: 0x100008, name: 'TIMESPLITTERS', game_id: 'SLUS-20090', country: 'North America', release: '2.00', sections: 40, segments: 3 },
    },
  ],
};
