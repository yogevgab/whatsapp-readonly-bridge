import { loadConfig } from './config/loader.js';
import { createDb } from './db/client.js';
import { insertMessage, upsertChat } from './db/repository.js';
import { BaileysAdapter } from './adapters/baileys/index.js';
import { processMessage } from './pipeline/index.js';
import { BridgeEventBus } from './events.js';
import { createServer } from './api/server.js';
import logger from './logger.js';

async function main() {
  // 1. Load config
  const config = loadConfig();

  // 2. Create DB
  const db = createDb(config.database.path);
  logger.info({ path: config.database.path }, 'Database ready');

  // 3. Create event bus
  const eventBus = new BridgeEventBus();

  // 4. Create adapter
  const adapter = new BaileysAdapter(config.adapter.authDir, config.adapter.syncFullHistory);

  if (config.adapter.syncFullHistory) {
    logger.info('Full history sync enabled — historical chats and messages will be imported on first connection');
  }

  // 5. Wire adapter → pipeline → eventBus → DB persistence
  adapter.on('message', (rawEvent) => {
    const msg = processMessage(rawEvent, config);
    if (!msg) return;

    // Attach rawJson if storeRaw enabled
    if (config.database.storeRaw) {
      msg.rawJson = JSON.stringify(rawEvent.rawJson);
    }

    try {
      insertMessage(db, msg);
      eventBus.emitMessage(msg);
      logger.debug({ id: msg.id, chatJid: msg.chatJid }, 'Message ingested');
    } catch (err) {
      logger.error({ err, id: msg.id }, 'Failed to persist message');
    }
  });

  adapter.on('chat.update', (chatEvent) => {
    try {
      upsertChat(db, {
        jid: chatEvent.jid,
        name: chatEvent.name,
        type: chatEvent.isGroup ? 'group' : 'individual',
      });
      logger.debug({ jid: chatEvent.jid }, 'Chat upserted');
    } catch (err) {
      logger.error({ err, jid: chatEvent.jid }, 'Failed to upsert chat');
    }
  });

  adapter.on('connection', (status) => {
    logger.info({ status }, 'WhatsApp connection status changed');
  });

  // 6. Create and start API server
  const server = createServer({ config, db, eventBus, adapter });

  try {
    await server.listen({
      host: config.api.host,
      port: config.api.port,
    });
    logger.info(
      { host: config.api.host, port: config.api.port },
      'API server listening'
    );
  } catch (err) {
    logger.error({ err }, 'Failed to start API server');
    process.exit(1);
  }

  // 7. Connect adapter (prints QR on first run)
  try {
    await adapter.connect();
  } catch (err) {
    logger.error({ err }, 'Adapter connection failed');
  }

  // 8. Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down...');
    try {
      await adapter.disconnect();
      await server.close();
      logger.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fatal error during startup', err);
  process.exit(1);
});
