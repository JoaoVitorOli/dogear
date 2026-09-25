import type { Prisma } from '../../generated/prisma/client.js';
import type { TransactionRunner } from '../../shared/database/database.types.js';
import { generateOpaqueToken, hashToken } from '../../shared/security/opaque-token.js';
import { hashPassword } from '../../shared/security/password.js';
import type { UsersService } from '../users/users.service.js';
import type { ActivationTokensRepository } from './activation-tokens.repository.js';
import { InvalidActivationTokenError } from './auth.errors.js';

const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;

export class ActivationService {
  constructor(
    private readonly tokensRepository: ActivationTokensRepository,
    private readonly usersService: UsersService,
    private readonly runInTransaction: TransactionRunner,
  ) {}

  async issue(userId: string, tx: Prisma.TransactionClient): Promise<string> {
    const { token, tokenHash } = generateOpaqueToken();
    await this.tokensRepository.create({ userId, tokenHash, expiresAt: new Date(Date.now() + ACTIVATION_TTL_MS) }, tx);
    return token;
  }

  async activate(token: string, password: string): Promise<void> {
    const record = await this.tokensRepository.findByHash(hashToken(token));

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new InvalidActivationTokenError();
    }

    const passwordHash = await hashPassword(password);

    await this.runInTransaction(async (tx) => {
      const consumed = await this.tokensRepository.consume(record.id, tx);
      const activated = consumed && await this.usersService.activate(record.userId, passwordHash, tx);

      if (!activated) {
        throw new InvalidActivationTokenError();
      }

      await this.tokensRepository.invalidateAllForUser(record.userId, tx);
    });
  }
}