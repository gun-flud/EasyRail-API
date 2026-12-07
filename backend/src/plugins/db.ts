import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { createPool, checkDbConnection } from '../db/pool.js';
import { createDb, type Database } from '../db/index.js';
import { migrationsRunner } from '../db/migrate.js';
declare module 'fastify' {
	interface FastifyInstance {
		pool: Pool;
		db: Database;
	}
}
export interface DbPluginOptions {
	connectionString?: string;
	pool?: Pool;
}
async function dbPlugin(fastify: FastifyInstance, opts: DbPluginOptions): Promise<void> {
	const pool = opts.pool ?? (opts.connectionString ? createPool(opts.connectionString) : null);
	if (!pool) {
		throw new Error('dbPlugin requires either "pool" or "connectionString"');
	}
	pool.on('error', (err: Error) => {
		fastify.log.error(err, 'Postgres pool error');
	});
	const db = createDb(pool);
	try {
		await checkDbConnection(pool);
		await migrationsRunner(db);
	} catch (err) {
		if (!opts.pool) await pool.end();
		throw err;
	}
	fastify.decorate('pool', pool);
	fastify.decorate('db', db);
	fastify.addHook('onClose', async () => {
		if (!opts.pool) await pool.end();
	});
}
export default fp(dbPlugin, { name: 'db' });