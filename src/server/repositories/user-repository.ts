import { eq, getTableColumns, sql } from "drizzle-orm";
import { captureRecipients } from "@/lib/db/app-schema";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

/** Read-only user lookups for product routes (auth mutations live in @tgoliveira/secure-auth). */
export const userRepository = {
  async findByEmail(email: string) {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return user ?? null;
  },

  async findById(id: string, includeInbox = false) {
    const [user] = await db
      .select({
        ...getTableColumns(users),
        hasCaptureInbox: includeInbox
          ? sql<boolean>`exists(select 1 from ${captureRecipients} where ${captureRecipients.ownerId} = ${id})`
          : sql<boolean>`false`,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return user ?? null;
  },
};
