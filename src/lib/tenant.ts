import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export async function withTenant<T>(
  organizationId: string,
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
) {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT set_config('app.current_org_id', ${organizationId}, true)
    `;

    return operation(transaction);
  });
}
