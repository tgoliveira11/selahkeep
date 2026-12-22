import { z } from "zod";

export const portableVaultOpaqueScopeSchema = z
  .object({
    userId: z.guid(),
    resourceId: z.guid(),
  })
  .strict();

export const portableVaultPrepareSchema = z
  .object({
    credentialDbId: z.guid(),
    opaqueScope: portableVaultOpaqueScopeSchema,
  })
  .strict();

export const portableVaultBindSchema = z
  .object({
    mappingId: z.guid(),
    brokerEnvelopeId: z.guid(),
    requestId: z.guid(),
  })
  .strict();

export const portableVaultBrokerCompletionSchema = z
  .object({
    envelopeId: z.guid(),
    requestId: z.guid(),
    completionReceipt: z.string().min(1).max(16_384),
  })
  .strict();

export const portableVaultBrokerOperationCompletionSchema = z
  .object({
    requestId: z.guid(),
    completionReceipt: z.string().min(1).max(16_384),
  })
  .strict();

export const portableVaultFinalizedReceiptSchema = z
  .object({
    action: z.enum(["enroll", "unlock", "revoke"]),
    requestId: z.guid(),
    credentialId: z.string().min(1).max(2048),
    envelopeId: z.guid(),
    completed: z.literal(true),
    vaultUnlockEnabled: z.boolean().optional(),
  })
  .strict();

export type PortableVaultPrepareInput = z.infer<typeof portableVaultPrepareSchema>;
export type PortableVaultBindInput = z.infer<typeof portableVaultBindSchema>;
