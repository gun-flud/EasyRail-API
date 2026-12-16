import 'dotenv/config';
import { buildApp } from './app.js';
import { env } from './config/env.js';

const app = await buildApp({
	databaseUrl: env.DATABASE_URL
});

async function shutdown(signal: string) {
	app.log.info(`${signal} received, shutting down`);

	try {
		await app.close();
		process.exit(0);
	} catch (err) {
		app.log.error(err);
		process.exit(1);
	}
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

async function start() {
	try {
		await app.listen({
			port: env.BACKEND_PORT,
			host: env.BACKEND_HOST,
		});
	} catch (err) {
		app.log.error(err);
		process.exit(1);
	}
}

await start();
