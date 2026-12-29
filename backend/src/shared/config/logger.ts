import winston, { type Logger } from 'winston';
import config from './index.js';

const isProduction = config.node_env === 'production';

const baseFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

const transports: winston.transport[] = isProduction
  ? [new winston.transports.Console({ format: baseFormat })]
  : [
      new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
      new winston.transports.File({ filename: 'logs/combine.log' }),
      new winston.transports.Console({
        format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
      }),
    ];

const logger: Logger = winston.createLogger({
  level: isProduction ? 'info' : 'debug',
  format: baseFormat,
  defaultMeta: { service: 'api-monitoring' },
  transports,
});

export default logger;
