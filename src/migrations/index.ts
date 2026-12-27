import * as migration_20261227_online_cookies from "./20261227-online-cookies";

/**
 * The database's migrations, in order – run in production when the server
 * starts (`prodMigrations`, payload.config.ts), locally by
 * `pnpm payload migrate`. Each runs once; `payload-migrations` keeps track.
 */
export const migrations = [
  {
    up: migration_20261227_online_cookies.up,
    down: migration_20261227_online_cookies.down,
    name: "20261227-online-cookies",
  },
];
