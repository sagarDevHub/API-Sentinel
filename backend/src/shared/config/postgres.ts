import pg, {
  type Pool as PgPool,
  type PoolConfig,
  type QueryResult,
  type QueryResultRow,
} from 'pg';
import config from './index.js';
import logger from './logger.js';

const { Pool } = pg;

class PostgresConnection {
  private pool: PgPool | null = null;

  getPool(): PgPool {
    if (!this.pool) {
      const pgConfig = config.postgres;
      const poolConfig: PoolConfig = pgConfig.connectionString
        ? {
            connectionString: pgConfig.connectionString,
            ssl: pgConfig.ssl ? { rejectUnauthorized: false } : false,
            max: 10,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: pgConfig.host,
            port: pgConfig.port,
            database: pgConfig.database,
            user: pgConfig.user,
            password: pgConfig.password,
            ssl: pgConfig.ssl ? { rejectUnauthorized: false } : false,
            max: 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 2000,
          };

      this.pool = new Pool(poolConfig);

      this.pool.on('error', (err: Error) => {
        logger.error('Unexpected error on idle PG client:', err);
      });

      logger.info('PG Pool created');
    }

    return this.pool;
  }

  async testConnection(): Promise<Date> {
    const pool = this.getPool();
    const client = await pool.connect();
    try {
      const result = await client.query<{ now: Date }>('SELECT NOW()');
      const now = result.rows[0].now;
      logger.info(`PG connected successfully at: ${now}`);
      return now;
    } catch (error) {
      logger.error('Failed to connect to PG:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    const pool = this.getPool();
    const start = Date.now();
    try {
      const result = await pool.query<T>(text, params);
      const duration = Date.now() - start;
      logger.debug('Executed PG query:', {
        text,
        durationMs: duration,
        rows: result.rowCount,
      });
      return result;
    } catch (error) {
      logger.error('PG query error:', {
        text,
        durationMs: Date.now() - start,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      const currentPool = this.pool;
      this.pool = null;
      await currentPool.end();
      logger.info('PG pool closed');
    }
  }
}

export default new PostgresConnection();
