import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbClient } from "@/lib/db";
import { captureOperations as ops, userVaults } from "@/lib/db/app-schema";
import { noteRepository } from "@/modules/notes/repositories/note-repository";
import { noteVersionRepository } from "@/modules/notes/repositories/note-version-repository";
import { captureDigest, type CaptureBundle } from "@/lib/validation/capture";

export function captureRepository(tx: DbClient) {
  return {
    async issue(operation: Omit<typeof ops.$inferInsert, "expiresAt">) {
      await tx.execute(sql`delete from capture_operations where id in
        (select id from capture_operations where expires_at < now() - interval '1 day'
        order by expires_at limit 16 for update skip locked)`);
      await tx
        .insert(ops)
        .values({
          ...operation,
          expiresAt: sql`clock_timestamp() + interval '60 seconds'`,
        });
    },
    async claim(kind: "pair" | "save", verifier: string) {
      const [row] = await tx
        .select()
        .from(ops)
        .where(and(eq(ops.kind, kind), eq(ops.verifier, verifier)))
        .for("update");
      if (!row) throw new Error("Invalid operation");
      return row;
    },
    async consume(id: string) {
      const rows = await tx
        .update(ops)
        .set({ consumedAt: sql`clock_timestamp()` })
        .where(
          and(
            eq(ops.id, id),
            isNull(ops.consumedAt),
            sql`${ops.expiresAt} > clock_timestamp()`,
          ),
        )
        .returning({ id: ops.id });
      if (!rows.length) throw new Error("Expired operation");
    },
    async save(ownerId: string, bundle: CaptureBundle) {
      const [vault] = await tx
        .select({ id: userVaults.id, index: userVaults.encryptedVaultIndex })
        .from(userVaults)
        .where(eq(userVaults.userId, ownerId))
        .for("update");
      if (!vault || (await captureDigest(vault.index)) !== bundle.previous)
        throw new Error("Index changed");
      await noteRepository.create({ ...bundle.note, vaultId: vault.id }, tx);
      await noteVersionRepository.create(
        {
          ...bundle.version,
          vaultId: vault.id,
          noteId: bundle.note.id,
          versionNumber: 1,
        },
        tx,
      );
      await tx
        .update(userVaults)
        .set({ encryptedVaultIndex: bundle.index, updatedAt: new Date() })
        .where(eq(userVaults.id, vault.id));
    },
  };
}
