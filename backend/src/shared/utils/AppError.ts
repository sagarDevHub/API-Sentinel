class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors: unknown;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, errors: unknown = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = true;

    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
