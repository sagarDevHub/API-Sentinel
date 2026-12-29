export interface ApiSuccessResponse<T = unknown> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

export interface ApiErrorResponse<E = unknown> {
  success: false;
  statusCode: number;
  message: string;
  errors?: E;
  timestamp: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T = unknown> extends ApiSuccessResponse<T[]> {
  pagination: PaginationMeta;
}

export class ResponseFormatter {
  static success<T = null>(
    data: T = null as T,
    message = 'Success',
    statusCode = 200
  ): ApiSuccessResponse<T> {
    return {
      success: true,
      statusCode,
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  static error<E = unknown>(
    message = 'Internal Server Error',
    statusCode = 500,
    errors: E | null = null
  ): ApiErrorResponse<E> {
    return {
      success: false,
      statusCode,
      message,
      ...(errors !== null && { errors }),
      timestamp: new Date().toISOString(),
    };
  }

  static validationError<E = string[]>(
    errors: E = [] as unknown as E,
    message = 'Validation failed'
  ): ApiErrorResponse<E> {
    return {
      success: false,
      statusCode: 400,
      message,
      errors,
      timestamp: new Date().toISOString(),
    };
  }

  static paginated<T = unknown>(
    data: T[] = [],
    page: number | string = 1,
    limit: number | string = 10,
    total: number | string = 0,
    message = 'Success'
  ): PaginatedResponse<T> {
    const safeLimit = Math.max(1, Number(limit) || 10);
    const safePage = Math.max(1, Number(page) || 1);
    const safeTotal = Math.max(0, Number(total) || 0);
    const totalPages = Math.ceil(safeTotal / safeLimit);

    return {
      success: true,
      statusCode: 200,
      message,
      data,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: safeTotal,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPrevPage: safePage > 1,
      },
      timestamp: new Date().toISOString(),
    };
  }
}

export default ResponseFormatter;
