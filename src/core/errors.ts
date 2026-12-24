/* Centralized HTTP error types used by the API layer. */
export class HttpError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg = 'Bad request', details?: unknown) =>
  new HttpError(400, 'bad_request', msg, details);
export const unauthorized = (msg = 'Authentication required') =>
  new HttpError(401, 'unauthorized', msg);
export const forbidden = (msg = 'You do not have permission to perform this action') =>
  new HttpError(403, 'forbidden', msg);
export const notFound = (msg = 'Resource not found') => new HttpError(404, 'not_found', msg);
export const conflict = (msg = 'Resource already exists') => new HttpError(409, 'conflict', msg);
export const tooMany = (msg = 'Too many requests') => new HttpError(429, 'rate_limited', msg);
export const internal = (msg = 'Internal server error') => new HttpError(500, 'internal', msg);
export const accountLocked = (msg = 'Account temporarily locked due to repeated failed sign-in attempts') =>
  new HttpError(429, 'account_locked', msg);
