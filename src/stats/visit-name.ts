/**
 * A made-up name for a visit (“Quiet Otter”), so the admin can talk about
 * “the Otter who read Firefly” instead of a hex id. Derived only from the
 * visit's random id, which lives in one tab – the same person gets a new
 * name after a reload. Nothing about the visitor goes into it.
 *
 * Accounts get names of the same kind (`accountName`, kept as their admin
 * label) – but their animals are others: an account's name never equals a
 * visit's.
 */

const ADJECTIVES = [
  "Amber",
  "Brave",
  "Bright",
  "Calm",
  "Clever",
  "Cozy",
  "Curious",
  "Dapper",
  "Eager",
  "Fuzzy",
  "Gentle",
  "Golden",
  "Happy",
  "Humble",
  "Jolly",
  "Keen",
  "Lively",
  "Lucky",
  "Mellow",
  "Merry",
  "Misty",
  "Nimble",
  "Noble",
  "Plucky",
  "Polite",
  "Quick",
  "Quiet",
  "Rosy",
  "Rusty",
  "Shy",
  "Silver",
  "Sleepy",
  "Snappy",
  "Sneaky",
  "Sunny",
  "Swift",
  "Tidy",
  "Velvet",
  "Witty",
  "Zesty",
] as const;

const ANIMALS = [
  "Alpaca",
  "Badger",
  "Beaver",
  "Bison",
  "Crane",
  "Crow",
  "Dingo",
  "Dolphin",
  "Falcon",
  "Ferret",
  "Finch",
  "Fox",
  "Gecko",
  "Heron",
  "Hedgehog",
  "Ibis",
  "Koala",
  "Lemur",
  "Lynx",
  "Marten",
  "Moose",
  "Newt",
  "Ocelot",
  "Otter",
  "Owl",
  "Panda",
  "Pelican",
  "Puffin",
  "Quokka",
  "Raven",
  "Robin",
  "Seal",
  "Sloth",
  "Squirrel",
  "Stoat",
  "Tapir",
  "Toucan",
  "Walrus",
  "Wombat",
  "Yak",
] as const;

/** FNV-1a – small, stable and spreads short ids evenly. */
const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** Accounts' animals – none of them a visit's, so the names never meet. */
export const ACCOUNT_ANIMALS = [
  "Albatross",
  "Armadillo",
  "Axolotl",
  "Bear",
  "Buffalo",
  "Camel",
  "Capybara",
  "Cheetah",
  "Chipmunk",
  "Cougar",
  "Deer",
  "Donkey",
  "Eagle",
  "Elk",
  "Flamingo",
  "Gazelle",
  "Giraffe",
  "Goose",
  "Hamster",
  "Hare",
  "Hippo",
  "Jackal",
  "Jaguar",
  "Kiwi",
  "Lark",
  "Llama",
  "Magpie",
  "Meerkat",
  "Narwhal",
  "Orca",
  "Parrot",
  "Penguin",
  "Platypus",
  "Rabbit",
  "Salamander",
  "Sparrow",
  "Swan",
  "Tiger",
  "Turtle",
  "Zebra",
] as const;

/** The name a number picks from an adjective and one of the animals. */
const nameOf = (h: number, animals: readonly string[]) =>
  `${ADJECTIVES[h % ADJECTIVES.length]} ${
    animals[Math.floor(h / ADJECTIVES.length) % animals.length]
  }`;

/** The same id always gives the same name. */
export const visitName = (id: string) => nameOf(hash(id), ANIMALS);

/**
 * An account's name from its id – what it shows while its label is empty.
 * Hashed apart from visit ids (the prefix), with animals of its own.
 */
export const accountName = (id: string) =>
  nameOf(hash(`account:${id}`), ACCOUNT_ANIMALS);

/** A random account name – for a new label (account/labels.ts). */
export const newAccountName = (random = Math.random) =>
  nameOf(
    Math.floor(random() * ADJECTIVES.length * ACCOUNT_ANIMALS.length),
    ACCOUNT_ANIMALS
  );

/** The flag emoji of an ISO country code (“DE” → 🇩🇪) – empty if it isn't one. */
export const countryFlag = (code: string) =>
  /^[A-Z]{2}$/.test(code)
    ? String.fromCodePoint(
        ...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65)
      )
    : "";
