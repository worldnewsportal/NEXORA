/** Structured log levels for the central logger. */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
  readonly time: number;
  readonly data?: Readonly<Record<string, unknown>>;
}

export type LogSink = (entry: LogEntry) => void;

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

/**
 * Central structured logger. Systems log through this instead of console.
 * Keeps a bounded ring buffer so the editor can display recent logs.
 */
export class Logger {
  private sinks: LogSink[] = [];
  private buffer: LogEntry[] = [];

  constructor(
    private readonly scope: string,
    private minLevel: LogLevel = 'debug',
    private readonly maxBuffer: number = 500,
  ) {}

  setLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  addSink(sink: LogSink): void {
    this.sinks.push(sink);
  }

  removeSink(sink: LogSink): void {
    const i = this.sinks.indexOf(sink);
    if (i !== -1) this.sinks.splice(i, 1);
  }

  getRecent(): readonly LogEntry[] {
    return this.buffer;
  }

  debug(message: string, data?: Record<string, unknown>): void {
    this.log('debug', message, data);
  }

  info(message: string, data?: Record<string, unknown>): void {
    this.log('info', message, data);
  }

  warn(message: string, data?: Record<string, unknown>): void {
    this.log('warn', message, data);
  }

  error(message: string, data?: Record<string, unknown>): void {
    this.log('error', message, data);
  }

  private log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[this.minLevel]) return;
    const entry: LogEntry = { level, scope: this.scope, message, time: Date.now(), data };
    this.buffer.push(entry);
    if (this.buffer.length > this.maxBuffer) this.buffer.shift();
    for (const sink of this.sinks) sink(entry);
  }
}

/** Root logger factory; systems derive scoped child loggers. */
export class Log {
  private static readonly root = new Logger('nexora');

  static scoped(scope: string): Logger {
    return new Logger(`nexora:${scope}`);
  }

  static get root_(): Logger {
    return Log.root;
  }
}
