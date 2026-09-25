import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from './generated/prisma/client.js';
import { AuthService } from './modules/auth/auth.service.js';
import type { TokenSigner } from './modules/auth/types/auth.types.js';
import { EntitlementsRepository } from './modules/entitlements/entitlements.repository.js';
import { EntitlementsService } from './modules/entitlements/entitlements.service.js';
import { PartnersRepository } from './modules/partners/partners.repository.js';
import { PartnersService } from './modules/partners/partners.service.js';
import { UsersRepository } from './modules/users/users.repository.js';
import { UsersService } from './modules/users/users.service.js';
import type { TransactionRunner } from './shared/database/database.types.js';
import { LogNotifier } from './shared/notification/notifier.js';
import { ActivationService } from './modules/auth/activation.service.js';
import { ActivationTokensRepository } from './modules/auth/activation-tokens.repository.js';

export interface ContainerDeps {
  prisma: PrismaClient;
  signToken: TokenSigner;
  logger: FastifyBaseLogger;
  appUrl: string;
}

export function createContainer({ prisma, signToken, logger, appUrl }: ContainerDeps) {
  const runInTransaction: TransactionRunner = (fn) => prisma.$transaction(fn);
  const notifier = new LogNotifier(logger, appUrl);

  const usersRepository = new UsersRepository(prisma);
  const usersService = new UsersService(usersRepository);
  const authService = new AuthService(usersService, signToken);
  const activationService = new ActivationService(new ActivationTokensRepository(prisma), usersService, runInTransaction);
  const partnersRepository = new PartnersRepository(prisma);
  const partnersService = new PartnersService(partnersRepository);
  const entitlementsRepository = new EntitlementsRepository(prisma);
  const entitlementsService = new EntitlementsService(entitlementsRepository, usersService, runInTransaction, activationService, notifier);

  return { usersService, authService, activationService, partnersService, entitlementsService };
}

export type Container = ReturnType<typeof createContainer>;