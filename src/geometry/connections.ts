import { type Island, isHole } from "./islands";
import type { Point, Ring } from "./outline";
import {
  bounds,
  centroid,
  closestOnRing,
  crossesRing,
  distance,
  hull,
  perimeter,
  rayHit,
  resample,
  segmentDistance,
} from "./rings";

/**
 * What holds an inner contour (`start`) to the contour around it or to a
 * neighbour (`end`), from `from` on the one to `to` on the other.
 */
export type Connection = {
  from: Point;
  to: Point;
  length: number;
  start: Island;
  end: Island;
  /**
   * `flat`: a link at flange height, part of the flange plate.
   * `arch`: a bridge that rises into both walls.
   */
  kind: "flat" | "arch";
};

export type PlanOptions = {
  /** How far (mm) the flange reaches from an inner contour into the cookie. */
  innerFlange: number;
  /**
   * Flanges closer than this (mm) are linked: those of neighbouring holes
   * always, those near the wall when a support is needed there.
   */
  join: number;
  /** Longest open span (mm) that is still bridged flat. */
  flatSpan: number;
  /** Width of links and bridges. */
  width: number;
  /** Radius of the fillets where links meet flanges and walls. */
  fillet: number;
};

/** Spacing (mm) of the spots where a connection may start. */
const SAMPLE = 1.5;
/** Spacing (mm) of the spots checked for contact between flanges. */
const CONTACT_SAMPLE = 1;
/** How far (degrees) a connection may deviate from square to its contours. */
const MAX_TILT = 35;
/** About one support per this many mm around a group (its hull), 2 to 4. */
const SPACING = 45;
/** Groups up to this size (mm) are held well enough at a single spot. */
const SMALL_GROUP = 10;
/**
 * Arches should not come closer (mm, plus twice their width) – with their
 * fillets they would merge into a block. Flat links only keep their fillets
 * apart.
 */
const GAP = 6;
/** An arch counts as this much (mm) longer than a flat link. */
const ARCH_COST = 3;
/**
 * Embossing held at a wall gets a link wherever it reaches farther than this
 * (mm) from all that holds it – a long arm at its hand, not at the wall.
 */
const REACH = 20;
/** Extra cost (mm) for a support right next to another instead of opposite. */
const SPREAD_COST = 10;
/** Cost of a connection that crowds another – only if there is no other way. */
const CROWDED_COST = 1000;
/** Supports are compared per direction, in this many sectors around a group. */
const DIRECTIONS = 36;

type Candidate = Connection & { cost: number };

/** Inner contours that hang together over their flanges – one rigid piece. */
type Group = {
  members: Island[];
  center: Point;
  /** How many supports it needs, spread around it. */
  needed: number;
  /** The connections holding it (for spacing). */
  attached: Connection[];
};

/** An island's edges: its outline, and embossing's inner edges too. */
const edgesOf = (island: Island) => [island.ring, ...(island.inner ?? [])];

/** The spot on any of an island's edges closest to `point`. */
const closestOn = (point: Point, island: Island) => {
  let best: Point = island.ring[0];
  let bestDistance = Infinity;
  for (const edge of edgesOf(island)) {
    const spot = closestOnRing(point, edge);
    const length = distance(point, spot);
    if (length < bestDistance) {
      best = spot;
      bestDistance = length;
    }
  }
  return best;
};

/** Gap between the bounding boxes of two rings (0 if they overlap). */
const boxGap = (a: Ring, b: Ring) => {
  const p = bounds(a);
  const q = bounds(b);
  return Math.hypot(
    Math.max(0, p.minX - q.maxX, q.minX - p.maxX),
    Math.max(0, p.minY - q.maxY, q.minY - p.maxY)
  );
};

/**
 * Where `a` comes closer than `within` to `b`: one connection per stretch,
 * at its closest spot – unless it would cross a contour.
 */
const contactsBetween = (
  a: Island,
  b: Island,
  within: number,
  rings: Ring[]
): Connection[] => {
  if (boxGap(a.ring, b.ring) >= within) return [];
  const contacts: Connection[] = [];
  // Each of `a`'s edges on its own – a ring's inside may hold `b`.
  for (const edge of edgesOf(a)) {
    contacts.push(...contactsAlong(a, edge, b, within, rings));
  }
  return contacts;
};

/** The same along one edge of `a`. */
const contactsAlong = (
  a: Island,
  edge: Ring,
  b: Island,
  within: number,
  rings: Ring[]
): Connection[] => {
  const near = resample(edge, CONTACT_SAMPLE).map(({ point }) => {
    const to = closestOn(point, b);
    return { from: point, to, length: distance(point, to) };
  });
  const contacts: Connection[] = [];
  const close = (best: (typeof near)[number] | null) => {
    if (best && !rings.some((ring) => crossesRing(best.from, best.to, ring))) {
      contacts.push({ ...best, start: a, end: b, kind: "flat" });
    }
  };
  // Start the walk somewhere apart, so no stretch is split at the seam.
  const apart = near.findIndex(({ length }) => length >= within);
  let best: (typeof near)[number] | null = null;
  for (let k = 0; k < near.length; k++) {
    const sample = near[(Math.max(apart, 0) + k) % near.length];
    if (sample.length < within) {
      if (!best || sample.length < best.length) best = sample;
    } else {
      close(best);
      best = null;
    }
  }
  close(best);
  return contacts;
};

const angleBetween = (a: number, b: number) => {
  const turn = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(turn, 2 * Math.PI - turn);
};

/**
 * Plans what holds the inner contours of `parent` (`children`): holes in
 * cookie, or cookie in a hole.
 *
 * 1. Flanges of neighbouring holes that come closer than `join` are linked
 *    flat – the closest pairs first, only as many as it takes to hold them
 *    together; so are pieces of embossing (a word's letters). Linked like
 *    this, they form a group, held as one piece – a piece of embossing held
 *    at one spot only gets one more support of its own (2b.).
 * 2. Then the groups are held one by one, the one closest to what is held
 *    already first (like a minimum spanning tree), each by the cheapest set
 *    of supports – to the wall or to groups held already – spread around it:
 *    two at least 90° apart, more for large groups, one for tiny ones.
 *    Cheap means short, about square to both contours, flat rather than
 *    arched, and not crowding another connection. Where a flange comes
 *    close to the wall, that is a short flat link.
 *
 * Short open spans become flat links, longer ones arches – embossing only
 * ever flat. Cookie in a hole is only ever held by arches across the
 * opening, never joined.
 */
const planInside = (
  parent: Island,
  children: Island[],
  planned: Connection[],
  options: PlanOptions
) => {
  const overOpening = isHole(parent);
  /**
   * How far an island's flange reaches into the gap between contours –
   * embossing has none, it stands straight up from its edge.
   */
  const reach = (island: Island) => {
    if (overOpening || island.depth === 0 || island.relief) return 0;
    return options.innerFlange;
  };
  /** How far apart two connections must stay. */
  const spacing = (a: Connection, b: Connection) =>
    a.kind === "flat" && b.kind === "flat"
      ? options.width + 2 * options.fillet
      : GAP + 2 * options.width;
  const around = [parent, ...children];
  const rings = around.flatMap(edgesOf);
  const maxTilt = Math.cos((MAX_TILT * Math.PI) / 180);

  // Where flanges come close: to each other, and to the parent's wall.
  const close: Connection[] = [];
  const wallward: Connection[] = [];
  if (!overOpening) {
    for (const [i, child] of children.entries()) {
      for (const other of [parent, ...children.slice(i + 1)]) {
        // Embossing near embossing (a word's letters) is linked like holes'
        // flanges: one group, held as one piece – not each letter by its own
        // two supports, a thicket of links. Near a hole it is still a piece
        // of its own (2.): it has no flange to come close.
        if (
          other !== parent &&
          Boolean(child.relief) !== Boolean(other.relief)
        ) {
          continue;
        }
        const within = options.join + reach(child) + reach(other);
        const found = contactsBetween(child, other, within, rings);
        (other === parent ? wallward : close).push(...found);
      }
    }
  }

  // 1. Link neighbouring flanges, the closest first – but only as many as it
  //    takes to hold them together (a spanning tree), no criss-cross. The
  //    holes linked like this form a group, held as one piece.
  const root = children.map((_, i) => i);
  const find = (i: number) => {
    let found = i;
    while (root[found] !== found) found = root[found];
    return found;
  };
  // Embossing against a hole's wall is one piece with it already – no link.
  for (const [i, child] of children.entries()) {
    for (const other of child.joined ?? []) {
      const j = children.indexOf(other);
      if (j >= 0 && find(i) !== find(j)) root[find(i)] = find(j);
    }
  }
  const links: Connection[] = [];
  for (const contact of close.sort((a, b) => a.length - b.length)) {
    const a = find(children.indexOf(contact.start));
    const b = find(children.indexOf(contact.end));
    if (a === b) continue;
    root[a] = b;
    links.push(contact);
  }
  const byRoot = new Map<number, Island[]>();
  for (const [i, child] of children.entries()) {
    byRoot.set(find(i), [...(byRoot.get(find(i)) ?? []), child]);
  }
  const groupOf = new Map<Island, Group>();
  const groups = [...byRoot.values()].map((members): Group => {
    let weight = 0;
    let cx = 0;
    let cy = 0;
    for (const { ring, area } of members) {
      const [x, y] = centroid(ring);
      cx += x * area;
      cy += y * area;
      weight += area;
    }
    const center: Point = [cx / weight, cy / weight];
    const outline = hull(members.flatMap(({ ring }) => ring));
    const { minX, minY, maxX, maxY } = bounds(outline);
    const needed =
      Math.max(maxX - minX, maxY - minY) <= SMALL_GROUP
        ? 1
        : Math.max(2, Math.min(4, Math.round(perimeter(outline) / SPACING)));
    const group: Group = {
      members,
      center,
      needed,
      attached: [],
    };
    for (const member of members) groupOf.set(member, group);
    return group;
  });
  const anchored = new Set<Group>();

  /** Short open spans flat, longer ones arched; the cost of each. */
  const rate = (
    start: Island,
    from: Point,
    to: Point,
    end: Island
  ): Candidate => {
    const length = distance(from, to);
    const open = length - reach(start) - reach(end);
    // Embossing is held flat however far – it cuts nothing.
    const flat = start.relief || end.relief || open <= options.flatSpan;
    const kind = !overOpening && flat ? "flat" : "arch";
    const cost = Math.max(open, 0) + (kind === "arch" ? ARCH_COST : 0);
    return { from, to, length, start, end, kind, cost };
  };
  /** Every way a group could be held: spokes and nearest spots. */
  const candidatesOf = (group: Group, strict: boolean) => {
    const found: Candidate[] = [];
    const add = (start: Island, from: Point, to: Point, end: Island) =>
      found.push(rate(start, from, to, end));
    for (const member of group.members) {
      for (const { point, normal } of resample(member.ring, SAMPLE)) {
        // Straight outwards, like a spoke – if it also meets what it reaches
        // about square (an oblique joint would leave a wedge) …
        let hit = { distance: Infinity, square: 0 };
        let target: Island | null = null;
        for (const island of around) {
          for (const edge of edgesOf(island)) {
            const next = rayHit(point, normal, edge);
            if (next.distance < hit.distance) {
              hit = next;
              target = island;
            }
          }
        }
        if (
          target &&
          groupOf.get(target) !== group &&
          (!strict || hit.square >= maxTilt)
        ) {
          add(
            member,
            point,
            [
              point[0] + normal[0] * hit.distance,
              point[1] + normal[1] * hit.distance,
            ],
            target
          );
        }
        // … or to the nearest spot of a contour around, if not too oblique.
        for (const island of around) {
          if (groupOf.get(island) === group) continue;
          const to = closestOn(point, island);
          const length = distance(point, to);
          const facing =
            ((to[0] - point[0]) * normal[0] + (to[1] - point[1]) * normal[1]) /
            (length || 1);
          if (facing < (strict ? maxTilt : 0)) continue;
          if (rings.some((ring) => crossesRing(point, to, ring))) continue;
          add(member, point, to, island);
        }
      }
    }
    return found;
  };
  const candidates = new Map(
    groups.map((group) => [group, candidatesOf(group, true)])
  );
  // Where a flange comes close to the wall, it is held most cheaply.
  for (const { start, from, to, end } of wallward) {
    const group = groupOf.get(start);
    if (group) candidates.get(group)?.push(rate(start, from, to, end));
  }

  const chosen: Connection[] = [];
  const choose = (connection: Connection) => {
    chosen.push(connection);
    for (const island of [connection.start, connection.end]) {
      groupOf.get(island)?.attached.push(connection);
    }
  };
  /** Would two supports of the same group converge or run side by side? */
  const converge = (a: Connection, b: Connection) =>
    // Spokes of a small shape start close together – fine, as long as they
    // spread out: their far ends at least the gap apart.
    distance(a.to, b.to) < spacing(a, b) ||
    segmentDistance(a.from, a.to, b.from, b.to) <
      0.9 * Math.min(spacing(a, b), distance(a.from, b.from));
  /** Too close to another connection? */
  const crowded = (candidate: Connection, own: Connection[]) =>
    [...planned, ...links, ...chosen].some(
      (other) =>
        !own.includes(other) &&
        segmentDistance(candidate.from, candidate.to, other.from, other.to) <
          spacing(candidate, other)
    ) || own.some((other) => converge(candidate, other));

  type Option = Candidate & { angle: number; score: number };
  /** The cheapest way in each direction to something held already. */
  const optionsOf = (group: Group) => {
    const best = new Map<number, Option>();
    for (const candidate of candidates.get(group) ?? []) {
      const target = groupOf.get(candidate.end);
      if (target && !anchored.has(target)) continue;
      const angle = Math.atan2(
        candidate.from[1] - group.center[1],
        candidate.from[0] - group.center[0]
      );
      const bin =
        Math.floor(((angle + Math.PI) / (2 * Math.PI)) * DIRECTIONS) %
        DIRECTIONS;
      const score =
        candidate.cost +
        (crowded(candidate, group.attached) ? CROWDED_COST : 0);
      const current = best.get(bin);
      if (!current || score < current.score) {
        best.set(bin, { ...candidate, angle, score });
      }
    }
    return [...best.values()];
  };
  /**
   * The cheapest `count` supports at least `separation` apart; spaced
   * evenly is best.
   */
  const bestSet = (options: Option[], count: number, separation: number) => {
    const ideal = (2 * Math.PI) / count;
    let best: Option[] = [];
    let bestScore = Infinity;
    const pick = (next: number, set: Option[]) => {
      if (set.length === count) {
        let score = 0;
        for (const option of set) {
          const nearest = Math.min(
            Math.PI,
            ...set
              .filter((other) => other !== option)
              .map((other) => angleBetween(option.angle, other.angle))
          );
          score +=
            option.score + SPREAD_COST * Math.max(0, 1 - nearest / ideal);
        }
        if (score < bestScore) {
          best = set;
          bestScore = score;
        }
        return;
      }
      for (let i = next; i < options.length; i++) {
        const option = options[i];
        const fits = set.every(
          (other) =>
            angleBetween(option.angle, other.angle) >= separation &&
            !converge(option, other)
        );
        if (fits) pick(i + 1, [...set, option]);
      }
    };
    pick(0, []);
    return best;
  };

  // Embossing against the wall around is held there already: anchored from
  // the start – others may hold on to it – and only where it reaches far
  // from what holds it does it get links of its own, at the end (3.).
  const touching = groups.filter((group) =>
    group.members.some((member) => (member.contacts ?? []).length > 0)
  );
  for (const group of touching) anchored.add(group);

  // 2. Hold the groups one by one, the one closest to what is held already
  //    first, each with the best set of supports spread around it (fewer if
  //    there is no way to spread them).
  for (;;) {
    const pending = groups.filter((group) => !anchored.has(group));
    if (pending.length === 0) break;
    let next: { group: Group; options: Option[] } | null = null;
    let nearest = Infinity;
    for (const group of pending) {
      const options = optionsOf(group);
      const cheapest = Math.min(...options.map(({ score }) => score));
      if (cheapest < nearest) {
        next = { group, options };
        nearest = cheapest;
      }
    }
    if (!next) {
      // Nothing about square: take the nearest way out at all.
      const group = pending[0];
      anchored.add(group);
      const way = candidatesOf(group, false)
        .filter(({ end }) => end === parent)
        .reduce<Candidate | null>(
          (shortest, candidate) =>
            !shortest || candidate.cost < shortest.cost ? candidate : shortest,
          null
        );
      if (way) choose(way);
      continue;
    }
    const { group, options } = next;
    const separation = Math.PI / group.needed;
    let set: Option[] = [];
    for (let count = group.needed; count > 0 && set.length === 0; count--) {
      set = bestSet(options, count, separation);
    }
    for (const { angle: _, score: __, ...connection } of set) {
      choose(connection);
    }
    anchored.add(group);
  }

  // 2b. Embossing linked to its neighbours: a piece held at one spot only –
  //     a word's first or last letter – would dangle from it. One more
  //     support of its own, the cheapest, unless it is tiny.
  const holdsAt = (island: Island) =>
    [...links, ...chosen].filter(
      ({ start, end }) => start === island || end === island
    ).length;
  for (const group of groups) {
    if (group.members.length < 2) continue;
    for (const member of group.members) {
      if (!member.relief || holdsAt(member) >= 2) continue;
      const { minX, minY, maxX, maxY } = bounds(member.ring);
      if (Math.max(maxX - minX, maxY - minY) <= SMALL_GROUP) continue;
      const pick = (candidates.get(group) ?? [])
        .filter(({ start }) => start === member)
        .map((candidate) => ({
          candidate,
          score:
            candidate.cost +
            (crowded(candidate, group.attached) ? CROWDED_COST : 0),
        }))
        .sort((a, b) => a.score - b.score)[0];
      if (pick && pick.score < CROWDED_COST) choose(pick.candidate);
    }
  }

  // 3. Embossing held at the wall: wherever it reaches farther than REACH
  //    from all that holds it – its contacts, the links at it – one more
  //    link there, the cheapest. The farthest reach first.
  const spotsOf = new Map(
    touching.map((group) => [
      group,
      group.members.flatMap((member) =>
        resample(member.ring, SAMPLE).map(({ point }) => point)
      ),
    ])
  );
  const holdsOf = (group: Group) => [
    ...group.members.flatMap((member) => member.contacts ?? []),
    ...group.attached.map((connection) =>
      groupOf.get(connection.start) === group ? connection.from : connection.to
    ),
  ];
  /** A group's spot farthest from all that holds it, if beyond REACH. */
  const farthestOf = (group: Group) => {
    const holds = holdsOf(group);
    let far: { spot: Point; reach: number } | null = null;
    for (const spot of spotsOf.get(group) ?? []) {
      const reach = Math.min(...holds.map((hold) => distance(spot, hold)));
      if (reach > REACH && (!far || reach > far.reach)) far = { spot, reach };
    }
    return far;
  };
  // First only links between embossing – each holds both of its ends, a
  // hand's may hold the foot it reaches. Then to anything, walls included.
  for (const toEmbossing of [true, false]) {
    const done = new Set<Group>();
    for (let round = 0; round < 4 * touching.length; round++) {
      let next: { group: Group; spot: Point; reach: number } | null = null;
      for (const group of touching) {
        if (done.has(group)) continue;
        const far = farthestOf(group);
        if (far && (!next || far.reach > next.reach)) next = { group, ...far };
      }
      if (!next) break;
      const { group, spot } = next;
      const pick = (candidates.get(group) ?? [])
        .filter(
          ({ from, end }) =>
            distance(from, spot) <= REACH / 2 &&
            (!toEmbossing || Boolean(end.relief))
        )
        .map((candidate) => ({
          candidate,
          score:
            candidate.cost +
            (crowded(candidate, group.attached) ? CROWDED_COST : 0),
        }))
        .sort((a, b) => a.score - b.score)[0];
      if (!pick || pick.score >= CROWDED_COST) {
        // Nothing to hold it there – in this pass.
        done.add(group);
        continue;
      }
      choose(pick.candidate);
    }
  }

  planned.push(...links, ...chosen);
};

/**
 * Plans all connections that hold the inner contours (see `planInside`).
 * Pure geometry on the contours – the solids are built from it later.
 */
export const planConnections = (islands: Island[], options: PlanOptions) => {
  const planned: Connection[] = [];
  for (const parent of islands) {
    const children = islands.filter((island) => island.parent === parent);
    if (children.length > 0) planInside(parent, children, planned, options);
  }
  return planned;
};
