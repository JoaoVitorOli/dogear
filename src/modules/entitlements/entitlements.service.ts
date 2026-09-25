import { EntitlementStatus, Prisma, UserStatus } from '../../generated/prisma/client.js';
import type { TransactionRunner } from '../../shared/database/database.types.js';
import type { Notifier } from '../../shared/notification/notifier.js';
import type { ActivationService } from '../auth/activation.service.js';
import type { UsersService } from '../users/users.service.js';
import type { GrantEntitlementDto } from './dtos/grant-entitlement.dto.js';
import { EntitlementAlreadyActiveError, EntitlementConflictError } from './entitlements.errors.js';
import type { EntitlementsRepository } from './entitlements.repository.js';

export class EntitlementsService {
  constructor(
    private readonly entitlementsRepository: EntitlementsRepository,
    private readonly usersService: UsersService,
    private readonly runInTransaction: TransactionRunner,
    private readonly activationService: ActivationService,
    private readonly notifier: Notifier,
  ) {}

  async grant(partnerId: string, data: GrantEntitlementDto) {
    const { entitlement, user, activationToken } = await this.grantInTransaction(partnerId, data);

    if (activationToken) {
      await this.notifier
        .sendActivation({ email: user.email, name: user.name, token: activationToken })
        .catch(() => undefined);
    }

    return {
      id: entitlement.id,
      status: entitlement.status,
      externalCustomerId: entitlement.externalCustomerId,
      grantedAt: entitlement.grantedAt,
      user: { id: user.id, email: user.email, status: user.status },
    };
  }

  private async grantInTransaction(partnerId: string, data: GrantEntitlementDto) {
    try {
      return await this.runInTransaction(async (tx) => {
        const user = await this.usersService.findOrCreatePending({ email: data.email, name: data.name || null }, tx);
        const existing = await this.entitlementsRepository.findByPartnerAndUser(partnerId, user.id, tx);

        if (existing?.status === EntitlementStatus.ACTIVE) {
          throw new EntitlementAlreadyActiveError();
        }

        const entitlement = existing
          ? await this.entitlementsRepository.reactivate(existing.id, data.externalCustomerId ?? existing.externalCustomerId, tx)
          : await this.entitlementsRepository.create(
            { partnerId, userId: user.id, externalCustomerId: data.externalCustomerId || null },
            tx,
          );

        const activationToken = user.status === UserStatus.PENDING
          ? await this.activationService.issue(user.id, tx)
          : null;

        return { entitlement, user, activationToken };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new EntitlementConflictError();
      }
      throw error;
    }
  }
}