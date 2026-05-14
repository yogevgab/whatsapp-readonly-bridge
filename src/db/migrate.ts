/**
 * Manual migration script: npm run db:migrate
 * Creates the SQLite database and runs the initial migration.
 */
import { loadConfig } from '../config/loader.js';
import { createDb } from './client.js';
import logger from '../logger.js';

const config = loadConfig();
createDb(config.database.path);
logger.info({ path: config.database.path }, 'Database migrated successfully');
