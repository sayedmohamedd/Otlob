import type { PrismaService } from '../prisma/prisma.service';

export interface BranchScope {
  readonly tenantId: string;
  readonly branchId: string;
}

/**
 * This phase runs one branch per deployment, so the scope comes from the only
 * active branch on the server. It never comes from the request body (design 1.5).
 */
export async function activeBranchScope(prisma: PrismaService): Promise<BranchScope> {
  const branch = await prisma.branch.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!branch) throw new Error('No active branch is configured');
  return { tenantId: branch.tenantId, branchId: branch.id };
}
