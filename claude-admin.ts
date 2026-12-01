// Temporary: a test admin for a browser check – CHECK_DELETE=1 removes it.
import config from "@payload-config";
import { getPayload } from "payload";
const payload = await getPayload({ config });
const email = "claude-check@localhost.invalid";
await payload.delete({ collection: "users", where: { email: { equals: email } }, overrideAccess: true });
if (!process.env.CHECK_DELETE) {
  await payload.create({ collection: "users", data: { email, password: process.env.CHECK_PW as string }, overrideAccess: true });
}
console.log("ok");
process.exit(0);
