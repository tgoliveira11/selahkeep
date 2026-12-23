import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { DbClient } from "@/lib/db";
import {
  captureInbox as inbox,
  captureRecipients as recipients,
} from "@/lib/db/app-schema";
import type { Deposit, RecipientFields } from "@/lib/validation/capture-inbox";

export function inboxRepository(tx: DbClient) {
  return {
    async recipientKeys(ownerId: string) {
      const rows = await tx
        .select({ id: recipients.keyId })
        .from(recipients)
        .where(eq(recipients.ownerId, ownerId));
      return new Set(rows.map((row) => row.id));
    },
    async register(
      ownerId: string,
      keyId: string,
      { recipient, wrapped, iv }: RecipientFields,
    ) {
      await tx
        .insert(recipients)
        .values({ id: recipient, ownerId, keyId, wrapped, iv });
    },
    async deposit(ownerId: string, keyId: string, item: Deposit) {
      const [address] = await tx
        .select({ id: recipients.id })
        .from(recipients)
        .where(
          and(
            eq(recipients.ownerId, ownerId),
            eq(recipients.id, item.recipient),
            eq(recipients.keyId, keyId),
          ),
        )
        .for("update");
      if (!address) throw new Error("Invalid destination");
      const [row] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(inbox)
        .where(and(eq(inbox.ownerId, ownerId), isNotNull(inbox.sealed)));
      if (row.total >= 100) throw new Error("Inbox full");
      await tx.insert(inbox).values({ ...item, ownerId });
    },
    pending(ownerId: string) {
      return tx
        .select({
          id: inbox.id,
          recipient: inbox.recipient,
          sealed: inbox.sealed,
          iv: recipients.iv,
          wrapped: recipients.wrapped,
        })
        .from(inbox)
        .innerJoin(
          recipients,
          and(
            eq(recipients.id, inbox.recipient),
            eq(recipients.ownerId, inbox.ownerId),
          ),
        )
        .where(and(eq(inbox.ownerId, ownerId), isNotNull(inbox.sealed)))
        .orderBy(inbox.createdAt, inbox.id)
        .limit(1);
    },
    async consume(ownerId: string, id: string) {
      const [found] = await tx
        .update(inbox)
        .set({ sealed: null })
        .where(
          and(
            eq(inbox.id, id),
            eq(inbox.ownerId, ownerId),
            isNotNull(inbox.sealed),
          ),
        )
        .returning({ id: inbox.id });
      if (!found) throw new Error("Unavailable capture");
    },
  };
}
