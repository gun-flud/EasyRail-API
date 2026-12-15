import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableColumns, getTableName } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { env } from '../config/env.js';
import { logger, type Logger } from '../config/logger.js';
import { createDb, type Database } from './index.js';
import { checkDbConnection, createPool } from './pool.js';
import {
	carriages,
	carriageTypeList,
	orders,
	passengers,
	refunds,
	routeDays,
	routes,
	seatTemplatesList,
	stations,
	stops,
	ticketSegment,
	ticketSnapshot,
	trips,
	users,
} from './schema.js';

const BATCH_SIZE = 500;
const SEED_ROOT = fileURLToPath(new URL('../../seed-data', import.meta.url));

type DbExecutor = Pick<Database, 'insert'>;

// seed-data/base
const BASE_TABLES: PgTable[] = [
	stations,
	carriageTypeList,
	seatTemplatesList,
];

//seed-data/small або seed-data/large
const PRESET_TABLES: PgTable[] = [
	users,
	routes,
	routeDays,
	stops,
	carriages,
	passengers,
	trips,
	orders,
	ticketSegment,
	ticketSnapshot,
	refunds,
];

function readTableFromCsv<T extends PgTable>(folder: string, table: T): Array<T['$inferInsert']> {
	const filePath = resolve(folder, `${getTableName(table)}.csv`);
	if (!existsSync(filePath)) return [];

	const lines = readFileSync(filePath, 'utf8')
		.split(/\r?\n/)
		.filter(line => line.trim() !== '');

	const headerLine = lines[0];
	if (!headerLine) return [];

	const headers = headerLine.split(',').map(h => h.trim());
	const columns = Object.entries(getTableColumns(table));

	return lines.slice(1).map(line => {
		const cells = line.split(',').map(c => c.trim());
		const raw = Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? '']));
		const row: Record<string, unknown> = {};

		for (const [tsKey, col] of columns) {
			const val = raw[col.name];
			if (!val || val.toUpperCase() === 'NULL') row[tsKey] = null;
			else if (col.dataType === 'number') row[tsKey] = Number(val);
			else if (col.dataType === 'boolean') row[tsKey] = val.toLowerCase() === 'true' || val === '1';
			else row[tsKey] = val;
		}

		return row as T['$inferInsert'];
	});
}

async function seedTable<T extends PgTable>(
	executor: DbExecutor,
	folder: string,
	table: T,
	log: Logger,
): Promise<void> {
	const rows = readTableFromCsv(folder, table);
	const fileName = `${getTableName(table)}.csv`;

	for (let i = 0; i < rows.length; i += BATCH_SIZE) {
		const batch = rows.slice(i, i + BATCH_SIZE);
		await executor.insert(table).values(batch).onConflictDoNothing();
	}

	log.info({ file: fileName, rows: rows.length }, 'Seeded table');
}

export async function seedFromCsv(
	db: Database,
	preset: 'small' | 'large',
	log: Logger = logger,
): Promise<void> {
	const baseFolder = resolve(SEED_ROOT, 'base');
	const presetFolder = resolve(SEED_ROOT, preset);

	await db.transaction(async tx => {
		for (const table of BASE_TABLES) {
			await seedTable(tx, baseFolder, table, log);
		}
		for (const table of PRESET_TABLES) {
			await seedTable(tx, presetFolder, table, log);
		}
	});
}

async function main(): Promise<void> {
	const arg = process.argv[2];
	if (arg !== undefined && arg !== 'small' && arg !== 'large') {
		throw new Error(`Unknown preset "${arg}". Expected "small" or "large".`);
	}

	const preset = arg ?? 'large';
	const pool = createPool(env.DATABASE_URL);

	try {
		await checkDbConnection(pool);
		const start = performance.now();

		await seedFromCsv(createDb(pool), preset, logger);

		const durationSec = Number(((performance.now() - start) / 1000).toFixed(2));
		logger.info({ preset, durationSec }, 'Seed completed');
	} finally {
		await pool.end();
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
	main().catch(err => {
		logger.error({ err }, 'Seed failed');
		process.exit(1);
	});
}