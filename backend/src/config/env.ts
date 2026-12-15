import dotenv from 'dotenv';
import * as z from 'zod';

dotenv.config({ path: ['../.env', '.env'] });

const isProduction = process.env.NODE_ENV === 'production';

function devDatabaseUrl(suffix = '') {
	if (isProduction) {
		return undefined;
	}

	const { DB_USER = 'postgres', 
			DB_PASSWORD = 'your_password', 
			DB_HOST = '127.0.0.1', 
			DB_PORT = '6543', 
			DB_NAME = 'easyrail_db' } = process.env;

	return `postgresql://${encodeURIComponent(DB_USER)}:${encodeURIComponent(DB_PASSWORD)}@${DB_HOST}:${DB_PORT}/${DB_NAME}${suffix}`;
}

const postgresUrl = z.string().regex(/^postgres(ql)?:\/\//, 'Must start with postgres:// or postgresql://');

const envSchema = z.object({
	NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
	BACKEND_HOST: z.enum(['127.0.0.1', 'localhost', '0.0.0.0']).default('127.0.0.1'),
	BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
	LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
	DATABASE_URL: postgresUrl,
	TEST_DATABASE_URL: postgresUrl.optional(),
});

const parsed = envSchema.safeParse({
	...process.env,
	DATABASE_URL: process.env.DATABASE_URL ?? devDatabaseUrl(),
	TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? devDatabaseUrl('_test'),
});

if (!parsed.success) {
	console.error('Invalid environment variables:');
	for (const issue of parsed.error.issues) {
		console.error(`- ${issue.path.join('.')}: ${issue.message}`);
	}
	process.exit(1);
}

process.env.DATABASE_URL = parsed.data.DATABASE_URL;
if (parsed.data.TEST_DATABASE_URL) {
	process.env.TEST_DATABASE_URL = parsed.data.TEST_DATABASE_URL;
}

export const env = parsed.data;
