type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const minLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) || 'info';

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[minLevel];
}

function formatLog(level: LogLevel, module: string, message: string, meta?: Record<string, any>): string {
  const timestamp = new Date().toISOString();
  const base = { timestamp, level, module, message, ...meta };
  if (process.env.NODE_ENV === 'production') {
    return JSON.stringify(base);
  }
  const metaStr = meta ? ' ' + JSON.stringify(meta) : '';
  return `[${timestamp}] [${level.toUpperCase()}] [${module}] ${message}${metaStr}`;
}

export function createLogger(module: string) {
  return {
    debug(message: string, meta?: Record<string, any>) {
      if (shouldLog('debug')) console.debug(formatLog('debug', module, message, meta));
    },
    info(message: string, meta?: Record<string, any>) {
      if (shouldLog('info')) console.log(formatLog('info', module, message, meta));
    },
    warn(message: string, meta?: Record<string, any>) {
      if (shouldLog('warn')) console.warn(formatLog('warn', module, message, meta));
    },
    error(message: string, meta?: Record<string, any>) {
      if (shouldLog('error')) console.error(formatLog('error', module, message, meta));
    },
  };
}
