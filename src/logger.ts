import pino from 'pino';

const level = process.env['LOG_LEVEL'] ?? 'info';
const pretty = process.env['LOG_PRETTY'] === 'true';

const logger = pino(
  { level },
  pretty
    ? pino.transport({ target: 'pino-pretty', options: { colorize: true } })
    : undefined
);

export default logger;
