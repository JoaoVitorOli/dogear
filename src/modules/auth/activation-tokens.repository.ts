import type { PrismaClient } from '../../generated/prisma/client.js';
import type { DbClient } from '../../shared/database/database.types.js';

export class ActivationTokensRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create(data: { userId: string; tokenHash: string; expiresAt: Date }, db: DbClient = this.prisma) {
    return db.activationToken.create({ data });
  }

  findByHash(tokenHash: string) {
    return this.prisma.activationToken.findUnique({ where: { tokenHash } });
  }

  async consume(id: string, db: DbClient = this.prisma): Promise<boolean> {
    const { count } = await db.activationToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  invalidateAllForUser(userId: string, db: DbClient = this.prisma) {
    return db.activationToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
  }
}