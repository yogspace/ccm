import { readdirSync, readFileSync } from "node:fs";
import Module, { type Manifold, type ManifoldToplevel } from "manifold-3d";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildCutter,
  type CutterParams,
  defaultParams,
  reliefReach,
} from "../src/geometry/cutter";
import type { Ring } from "../src/geometry/outline";
import { segmentDistance } from "../src/geometry/rings";
import { SIGNATURE_BAND } from "../src/geometry/signature";
import { inspect } from "./clean";
import { blob, shapes, stroke } from "./shapes";

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

/**
 * Drawings saved from the app (“Test case” in the dev server): their contours
 * and the dimensions they had. Every one of them is checked.
 */
const drawn = readdirSync(new URL("fixtures/", import.meta.url))
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.replace(/\.json$/, ""));

const fixture = (name: string) => {
  const { rings, emboss, ...params } = JSON.parse(
    readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), "utf8")
  ) as { rings: Ring[]; emboss?: Ring[] } & Partial<CutterParams>;
  return { rings, emboss, params };
};

type Case = {
  name: string;
  rings: Ring[];
  /** Drawn in the embossing ink. */
  emboss?: Ring[];
  params?: Partial<CutterParams>;
  /** At most this many arched bridges – no more than needed. */
  maxArches?: number;
};

/** Short gaps are linked flat – no arches at all. */
const flatOnly = new Set(["star with a star hole", "slot along the wall"]);

/** What some drawings must come out as, beyond being clean. */
const expected: Record<string, Pick<Case, "maxArches">> = {
  // Eyes and mouth linked flat, hung from two arches.
  poop: { maxArches: 2 },
  // Eyes, nose and teeth close together: linked flat into one piece, held
  // flat at the jaw and the cheek, by one arch on the far side.
  skull: { maxArches: 1 },
};

const cases: Case[] = [
  ...Object.entries(shapes).map(([name, rings]) => ({
    name,
    rings,
    maxArches: flatOnly.has(name) ? 0 : undefined,
  })),
  ...drawn.map((name) => ({
    name: `${name} (drawn)`,
    ...fixture(name),
    ...expected[name],
  })),
  {
    name: "poop, wide bridges",
    ...fixture("poop"),
    params: { ...fixture("poop").params, bridgeWidth: 6 },
  },
  {
    name: "poop, thin wall",
    ...fixture("poop"),
    params: { ...fixture("poop").params, wall: 0.8 },
  },
];

const build = (
  rings: Ring[],
  overrides: Partial<CutterParams> = {},
  emboss: Ring[] = []
) => {
  const params = { ...defaultParams, ...overrides };
  const cutter = buildCutter(wasm, rings, params, emboss);
  if (!cutter) throw new Error("no cutter");
  return { cutter, params };
};

describe.each(cases)(
  "$name",
  ({ rings, emboss, params: overrides, maxArches }) => {
    it("is one clean, easy to clean part", () => {
      const { cutter, params } = build(rings, overrides, emboss);
      try {
        const inspection = inspect(wasm, cutter.manifold, params);
        expect(inspection.parts).toBe(1);
        // Nothing presses into the dough (but embossing), nothing covers an
        // opening.
        if (!emboss) expect(inspection.inDough).toBeLessThan(0.5);
        expect(inspection.overOpenings).toBeLessThan(0.5);
        // No hairline slits or sharp corners next to inner blades.
        expect(inspection.slits.filter(({ area }) => area > 0.3)).toEqual([]);
        // Faces never overlap – the view would show plate over pockets.
        expect(inspection.overlaps).toBe(0);
      } finally {
        cutter.manifold.delete();
      }
    });

    it.skipIf(!emboss)("embosses what is drawn in pink", () => {
      const { cutter, params } = build(rings, overrides, emboss);
      const plain = build(rings, overrides);
      // Halfway up the embossing: there is more than without it.
      const z = params.flangeHeight + reliefReach(params) / 2;
      const area = (solid: Manifold) => {
        const slice = solid.slice(z);
        const value = slice.area();
        slice.delete();
        return value;
      };
      try {
        expect(area(cutter.manifold)).toBeGreaterThan(
          area(plain.cutter.manifold) + 1
        );
      } finally {
        cutter.manifold.delete();
        plain.cutter.manifold.delete();
      }
    });

    it("holds the inner blades with as little as needed", () => {
      const { cutter, params } = build(rings, overrides, emboss);
      cutter.manifold.delete();
      const arches = cutter.connections.filter(({ kind }) => kind === "arch");
      if (maxArches !== undefined) {
        expect(arches.length).toBeLessThanOrEqual(maxArches);
      }
      // Arches keep their distance, or they merge into a block.
      const gap = 6 + 2 * params.bridgeWidth;
      for (const [i, a] of arches.entries()) {
        for (const b of arches.slice(i + 1)) {
          const apart = segmentDistance(a.from, a.to, b.from, b.to);
          if (a.start !== b.start) expect(apart).toBeGreaterThanOrEqual(gap);
        }
      }
    });
  }
);

describe("parameters", () => {
  it("leaves out holes without cutouts", () => {
    const { cutter } = build(shapes.face, { cutouts: 0 });
    expect(cutter.connections).toEqual([]);
    cutter.manifold.delete();
  });

  it("mirrors the cutter for text", () => {
    const rings = fixture("poop").rings;
    const center = (mirror: number) => {
      const { cutter } = build(rings, { mirror });
      const { min, max } = cutter.manifold.boundingBox();
      const volume = cutter.manifold.volume();
      cutter.manifold.delete();
      return { x: (min[0] + max[0]) / 2, volume };
    };
    const plain = center(0);
    const mirrored = center(1);
    expect(mirrored.x).toBeCloseTo(-plain.x, 3);
    expect(mirrored.volume).toBeCloseTo(plain.volume, 0);
  });
});

describe("embossing", () => {
  // A ring drawn in the embossing ink around the face, clear of the eyes
  // and the mouth – and a blot over an eye, which is an opening.
  const emboss = [...stroke(0.5, 0.5, 0.32, 0.02), ...blob(0.38, 0.4, 0.08)];

  const solid = (
    rings: Ring[],
    overrides: Partial<CutterParams>,
    drawn: Ring[] = []
  ) => {
    const params = { ...defaultParams, ...overrides };
    const cutter = buildCutter(wasm, rings, params, drawn);
    if (!cutter) throw new Error("no cutter");
    return { cutter, params };
  };

  /** Cross-section area of a cutter at height `z`. */
  const areaAt = (rings: Ring[], z: number, overrides = {}, drawn: Ring[]) => {
    const { cutter } = solid(rings, overrides, drawn);
    const slice = cutter.manifold.slice(z);
    const area = slice.area();
    slice.delete();
    cutter.manifold.delete();
    return area;
  };

  it("is one part over no opening, held like a hole", () => {
    const { cutter, params } = solid(shapes.face, {}, emboss);
    const plain = solid(shapes.face, {}, []);
    try {
      const inspection = inspect(wasm, cutter.manifold, params);
      expect(inspection.parts).toBe(1);
      expect(inspection.overOpenings).toBeLessThan(0.5);
      // The embossed ring needs holding of its own, like one more hole.
      expect(cutter.connections.length).toBeGreaterThan(
        plain.cutter.connections.length
      );
    } finally {
      cutter.manifold.delete();
      plain.cutter.manifold.delete();
    }
  });

  it("holds a word as one piece – each letter at two spots at least", () => {
    // Seven letters in a row, none touching a wall: linked to each other
    // where they come close, the word held by a few supports – not each
    // letter by two of its own. The first and last get one more.
    const { rings, emboss: letters, params } = fixture("word");
    const { cutter } = solid(rings, params, letters);
    cutter.manifold.delete();
    const held = new Map<unknown, number>();
    for (const { start, end } of cutter.connections) {
      for (const island of [start, end]) {
        if (island.relief) held.set(island, (held.get(island) ?? 0) + 1);
      }
    }
    expect(held.size).toBe(7);
    for (const count of held.values()) expect(count).toBeGreaterThanOrEqual(2);
    const toWall = cutter.connections.filter(
      ({ start, end }) => !(start.relief && end.relief)
    );
    expect(toWall.length).toBeLessThan(7);
  });

  it("counts reaching a wall as held there – links only away from it", () => {
    // A bar across the whole round cookie: one piece with the wall at both
    // ends. Its links (it is long) stay away from those ends.
    const bar = (from: number, to: number): Ring => [
      [from, 0.47],
      [to, 0.47],
      [to, 0.53],
      [from, 0.53],
    ];
    const round = blob(0.5, 0.5, 0.45);
    const across = solid(round, {}, [bar(0, 1)]);
    try {
      expect(inspect(wasm, across.cutter.manifold, across.params).parts).toBe(
        1
      );
      const { min, max } = across.cutter.manifold.boundingBox();
      const ends = [min[0], max[0]];
      for (const { from } of across.cutter.connections) {
        for (const end of ends) {
          expect(Math.abs(from[0] - end)).toBeGreaterThan(10);
        }
      }
    } finally {
      across.cutter.manifold.delete();
    }
  });

  it("joins embossing that almost reaches a wall – no hairline gap", () => {
    // A bar ending 1 mm short of the wall on both sides (80 mm cookie):
    // closed, so it touches the wall like the one drawn all the way.
    const short = 1 / 80;
    const round = blob(0.5, 0.5, 0.45);
    const bar: Ring = [
      [0.05 + short, 0.47],
      [0.95 - short, 0.47],
      [0.95 - short, 0.53],
      [0.05 + short, 0.53],
    ];
    // Standing 10 mm out of the flange: above it, the gap would show.
    const { cutter, params } = solid(round, { relief: 10 }, [bar]);
    try {
      // Above the flange, a slice across the bar's ends: the bar runs into
      // the wall without a gap.
      const slice = cutter.manifold.slice(params.flangeHeight + 3);
      const row = wasm.CrossSection.square([200, 1], true);
      const cut = slice.intersect(row);
      try {
        expect(cut.decompose().length).toBe(1);
      } finally {
        for (const object of [cut, row, slice]) object.delete();
      }
    } finally {
      cutter.manifold.delete();
    }
  });

  it("leaves the cookie open around it", () => {
    const { cutter } = solid(shapes.face, {}, emboss);
    // In the middle of the face, between the ring and the eyes: no plate.
    const plate = cutter.manifold.slice(0.15);
    const middle = wasm.CrossSection.square([2, 2], true);
    const covered = plate.intersect(middle);
    try {
      expect(covered.isEmpty()).toBe(true);
    } finally {
      for (const object of [covered, middle, plate]) object.delete();
      cutter.manifold.delete();
    }
  });

  it("stands straight up from the bed – no foot, no flange, nothing rounded", () => {
    // A thin square drawn in the embossing ink on a round cookie.
    const square = (half: number): Ring => [
      [0.5 - half, 0.5 - half],
      [0.5 + half, 0.5 - half],
      [0.5 + half, 0.5 + half],
      [0.5 - half, 0.5 + half],
    ];
    const { cutter, params } = solid(blob(0.5, 0.5, 0.45), {}, [
      square(0.2),
      square(0.19),
    ]);
    // Inside the square, in mm (the cookie is 0.9 wide).
    const inside = (0.19 * 2 * params.size) / 0.9 - 0.1;
    const middle = wasm.CrossSection.square([inside, inside], true);
    const within = (z: number) => {
      const slice = cutter.manifold.slice(z);
      const part = slice.intersect(middle);
      const area = part.area();
      for (const object of [part, slice]) object.delete();
      return area;
    };
    try {
      // Inside the stroke nothing – no flange, no corners filled, and at
      // the bed no foot either: the stroke stands straight up.
      expect(within(params.flangeHeight / 2)).toBeLessThan(0.01);
      expect(within(0.1)).toBeLessThan(0.01);
    } finally {
      middle.delete();
      cutter.manifold.delete();
    }
  });

  it("presses into the baked cookie, its icing clear of it", () => {
    const { cutter } = solid(shapes.face, {}, emboss);
    const plain = solid(shapes.face, {}, []);
    const area = (rings: Ring[]) => {
      const section = new wasm.CrossSection(rings, "EvenOdd");
      const value = section.area();
      section.delete();
      return value;
    };
    try {
      expect(plain.cutter.imprint).toEqual([]);
      expect(area(cutter.imprint)).toBeGreaterThan(0);
      // Only on cookie – the blot over the eye is left out there.
      const both = new wasm.CrossSection(cutter.imprint, "EvenOdd");
      const dough = new wasm.CrossSection(cutter.outline, "EvenOdd");
      const icing = new wasm.CrossSection(cutter.icing, "EvenOdd");
      const outside = both.subtract(dough);
      const iced = both.intersect(icing);
      expect(outside.area()).toBeLessThan(1e-6);
      expect(iced.area()).toBeLessThan(1e-6);
      expect(area(cutter.icing)).toBeLessThan(area(plain.cutter.icing));
      for (const object of [both, dough, icing, outside, iced]) object.delete();
    } finally {
      cutter.manifold.delete();
      plain.cutter.manifold.delete();
    }
  });

  it("reaches as far out of the flange as set, no further", () => {
    const { flangeHeight, relief } = defaultParams;
    const end = flangeHeight + relief;
    const plain = (z: number) => areaAt(shapes.face, z, {}, []);
    const embossed = (z: number) => areaAt(shapes.face, z, {}, emboss);
    // Just below its end the embossing is there, just above only the walls.
    expect(embossed(end - 0.2) - plain(end - 0.2)).toBeGreaterThan(20);
    expect(embossed(end + 0.2)).toBeCloseTo(plain(end + 0.2), 1);
  });

  it("reaches as high as the walls at most", () => {
    const top = defaultParams.flangeHeight + defaultParams.bladeHeight;
    const { cutter } = solid(shapes.face, { relief: 25 }, emboss);
    try {
      expect(cutter.manifold.boundingBox().max[2]).toBeCloseTo(top, 3);
    } finally {
      cutter.manifold.delete();
    }
    const high = { relief: 25 };
    expect(
      areaAt(shapes.face, top - 0.3, high, emboss) -
        areaAt(shapes.face, top - 0.3, high, [])
    ).toBeGreaterThan(20);
  });

  it("still holds cookie in an opening by its arch", () => {
    const { cutter, params } = solid(shapes["cookie in a hole"], {}, [
      ...stroke(0.5, 0.5, 0.36, 0.02),
    ]);
    try {
      expect(inspect(wasm, cutter.manifold, params).parts).toBe(1);
      expect(cutter.connections.length).toBeGreaterThan(0);
    } finally {
      cutter.manifold.delete();
    }
  });
});

describe("the maker's mark", () => {
  // A plain round cookie: walls and flange, nothing else that could stand
  // in the way or be counted along.
  const round = stroke(0.5, 0.5, 0.4);

  /** Cross-section area at height `z`. */
  const at = (overrides: Partial<CutterParams>, z: number) => {
    const { cutter } = build(round, overrides);
    const slice = cutter.manifold.slice(z);
    const area = slice.area();
    slice.delete();
    cutter.manifold.delete();
    return area;
  };

  it.each([0, 1])("stands on the flange (mirror %i)", (mirror) => {
    const { flangeHeight } = defaultParams;
    // Just above the flange it is there, a little higher only the walls.
    expect(
      at({ mirror }, flangeHeight + 0.3) - at({ mirror }, flangeHeight + 0.9)
    ).toBeGreaterThan(5);
  });

  it("signs every piece that hangs on nothing else", () => {
    // Two round cookies far apart: two pieces, each signed.
    const apart = [...stroke(0.2, 0.5, 0.15), ...stroke(0.8, 0.5, 0.15)];
    const { cutter, params } = build(apart);
    const z = params.flangeHeight;
    const pieces = cutter.manifold.decompose();
    try {
      expect(pieces.length).toBe(2);
      for (const piece of pieces) {
        const low = piece.slice(z + 0.3);
        const high = piece.slice(z + 0.9);
        expect(low.area() - high.area()).toBeGreaterThan(5);
        low.delete();
        high.delete();
      }
    } finally {
      for (const piece of pieces) piece.delete();
      cutter.manifold.delete();
    }
  });

  it("keeps the flange wide enough for it", () => {
    const least = defaultParams.wall + SIGNATURE_BAND;
    expect(at({ flangeWidth: 1 }, 0.15)).toBeCloseTo(
      at({ flangeWidth: least }, 0.15),
      0
    );
  });
});
