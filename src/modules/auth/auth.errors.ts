import { BadRequestError, UnauthorizedError } from '../../shared/errors/app-errors.js';

export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    super('Invalid credentials');
  }
}

export class InvalidActivationTokenError extends BadRequestError {
  constructor() {
    super('Invalid or expired activation token');
  }
}