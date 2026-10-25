import "dotenv/config";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { DEMO_PASSWORD, DEMO_STUDENT_EMAILS } from "@/lib/demo-credentials";

/**
 * One-off: the demo cohort was seeded with unusable random passwords before demo accounts
 * became sign-in-able. This sets the shared demo password on the existing demo rows.
 * Fresh databases get it directly from the seed.
 */
async function main() {
  const updated = await db
    .update(users)
    .set({ passwordHash: hashPassword(DEMO_PASSWORD) })
    .where(inArray(users.email, [...DEMO_STUDENT_EMAILS]))
    .returning({ email: users.email });
  console.log(`Set demo password on ${updated.length} account(s):`);
  for (const row of updated) console.log(`  ${row.email}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
