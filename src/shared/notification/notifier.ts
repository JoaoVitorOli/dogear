import type { FastifyBaseLogger } from 'fastify';

export interface ActivationNotification {
  email: string;
  name: string | null;
  token: string;
}

export interface Notifier {
  sendActivation(input: ActivationNotification): Promise<void>;
}

export class LogNotifier implements Notifier {
  constructor(
    private readonly logger: FastifyBaseLogger,
    private readonly appUrl: string,
  ) {}

  async sendActivation({ email, token }: ActivationNotification): Promise<void> {
    const activationUrl = `${this.appUrl}/active?token=${encodeURIComponent(token)}`;
    this.logger.info({ to: email, activationUrl }, 'Activation email (simulated)');
  }
}