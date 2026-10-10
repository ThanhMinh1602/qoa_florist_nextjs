import pino from 'pino'

const isProd = process.env.NODE_ENV === 'production'

/**
 * API logger — pino (nhanh, JSON). Local: pretty print.
 * Level: LOG_LEVEL=debug|info|warn|error (default: info, debug khi không prod)
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  base: { service: 'qoa-florist-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(isProd
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:MM:ss',
            ignore: 'pid,hostname,service',
          },
        },
      }),
})

export default logger
