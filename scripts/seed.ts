import { loadEnvConfig } from "@next/env";
import { sql } from "drizzle-orm";
import { closeDb, getDb, categories, members } from "@/db";
import { buildAdminMemberSeed, SEED_CATEGORIES } from "@/db/seed-data";
import { getSeedEnv } from "@/lib/env";

loadEnvConfig(process.cwd());

async function main() {
  const seedEnv = getSeedEnv();
  const db = getDb();

  try {
    await db
      .insert(categories)
      .values(
        SEED_CATEGORIES.map((category) => ({
          name: category.name,
          icon: category.icon,
          defaultOffsets: [...category.defaultOffsets],
        }))
      )
      .onConflictDoNothing({ target: categories.name });

    const adminSeed = buildAdminMemberSeed({
      email: seedEnv.SEED_ADMIN_EMAIL,
      name: seedEnv.SEED_ADMIN_NAME,
    });

    const [existingAdmin] = await db
      .select({ id: members.id })
      .from(members)
      .where(sql`lower(${members.email}) = ${adminSeed.email}`)
      .limit(1);

    if (!existingAdmin) {
      await db.insert(members).values(adminSeed);
      console.log(`Seeded categories and admin member (${adminSeed.email}).`);
    } else {
      console.log(
        `Seeded categories; admin member already exists (${adminSeed.email}).`
      );
    }
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exitCode = 1;
});
