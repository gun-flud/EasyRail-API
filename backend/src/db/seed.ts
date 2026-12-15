import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableColumns, getTableName } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { env } from '../config/env.js';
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

const TABLES: PgTable[] = [
	stations,
	carriageTypeList,
	users,
	seatTemplatesList,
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

// Читає CSV-файл і записує в об'єкт для Drizzle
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

export async function seedFromCsv(db: Database, preset: 'small' | 'large'): Promise<void> {
	const folder = resolve(SEED_ROOT, preset);

	for (const table of TABLES) {
		const rows = readTableFromCsv(folder, table);
		for (let i = 0; i < rows.length; i += BATCH_SIZE) {
			await db.insert(table).values(rows.slice(i, i + BATCH_SIZE)).onConflictDoNothing();
		}
		console.log(`${getTableName(table)}.csv: ${rows.length} rows`);
	}
}

async function main(): Promise<void> {
	const preset = process.argv[2] === 'small' ? 'small' : 'large';
	const pool = createPool(env.DATABASE_URL);

	try {
		await checkDbConnection(pool);
		await seedFromCsv(createDb(pool), preset);
		console.log(`Seed "${preset}" completed.`);
	} finally {
		await pool.end();
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
	main().catch(err => {
		console.error('Seed failed:', err);
		process.exit(1);
	});
}