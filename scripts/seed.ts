import "dotenv/config";
import { ensureSeeded } from "@/db/seed";
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD, DEMO_PASSWORD, DEMO_STUDENT_EMAIL } from "@/lib/demo-credentials";

async function main() {
  await ensureSeeded();
  console.log(`Seed complete.\n  Student: ${DEMO_STUDENT_EMAIL} / ${DEMO_PASSWORD}\n  Admin:   ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASSWORD}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
