import '../src/config/env.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool } from '../src/config/database.js';
import { validateMigrationData } from '../src/services/migration-data.js';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const inputPath = path.resolve(
  process.argv[2] || path.join(scriptDir, '..', 'migration-data', 'firestore-export.json')
);
const dryRun = process.argv.includes('--dry-run');

function jsonValue(value) {
  return value === undefined ? null : JSON.stringify(value);
}

async function ensureIdentical(client, table, row, fields) {
  const existing = await client.query('SELECT * FROM ' + table + ' WHERE id = $1', [row.id]);
  if (!existing.rowCount) throw new Error('Could not verify existing ' + table + ' id ' + row.id);
  const actual = existing.rows[0];
  const mismatch = fields.some(field => {
    const expected = row[field] === undefined ? null : row[field];
    const received = actual[field] === null || actual[field] === undefined ? null : actual[field];
    return String(expected) !== String(received);
  });
  if (mismatch) throw new Error('Existing ' + table + ' id ' + row.id + ' has different data; import stopped.');
}

async function insertRecord(client, table, row, columns, fields) {
  const values = columns.map(column => {
    if (column === 'created_at' && !row[column]) return new Date().toISOString();
    return row[column] === undefined ? null : row[column];
  });
  const placeholders = values.map((value, index) => '$' + (index + 1)).join(', ');
  const result = await client.query(
    'INSERT INTO ' + table + '(' + columns.join(', ') + ') VALUES (' + placeholders + ') ON CONFLICT (id) DO NOTHING RETURNING id',
    values
  );
  if (!result.rowCount) await ensureIdentical(client, table, row, fields);
}

async function importAudit(client, entry) {
  const sourceId = String(entry.document_id || entry.source_id || '');
  if (!sourceId) throw new Error('An audit entry is missing its Firestore document ID.');
  const result = await client.query(
    `INSERT INTO family_audit_log(
       source_id, actor_id, actor_email, operation, table_name, row_id, old_data, new_data, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, COALESCE($9::timestamptz, now()))
     ON CONFLICT (source_id) DO NOTHING
     RETURNING id`,
    [
      sourceId,
      entry.actor_id || null,
      entry.actor_email || null,
      entry.operation,
      entry.table_name,
      entry.row_id || null,
      jsonValue(entry.old_data),
      jsonValue(entry.new_data),
      entry.created_at || null,
    ]
  );
  if (!result.rowCount) {
    const existing = await client.query(
      'SELECT operation, table_name, row_id, old_data, new_data FROM family_audit_log WHERE source_id = $1',
      [sourceId]
    );
    if (!existing.rowCount) throw new Error('Could not verify existing audit source ' + sourceId);
    const prior = existing.rows[0];
    if (prior.operation !== entry.operation || prior.table_name !== entry.table_name ||
        Number(prior.row_id) !== Number(entry.row_id) ||
        JSON.stringify(prior.old_data) !== JSON.stringify(entry.old_data || null) ||
        JSON.stringify(prior.new_data) !== JSON.stringify(entry.new_data || null)) {
      throw new Error('Existing audit source ' + sourceId + ' has different data; import stopped.');
    }
  }
}

async function resetIdentity(client, table) {
  await client.query(
    `SELECT setval(
       pg_get_serial_sequence($1, 'id'),
       COALESCE((SELECT MAX(id) FROM ` + table + `), 1),
       EXISTS(SELECT 1 FROM ` + table + `)
     )`,
    [table]
  );
}

async function main() {
  const raw = JSON.parse(await readFile(inputPath, 'utf8'));
  const data = validateMigrationData(raw);
  const counts = {
    castes: data.castes.length,
    gotras: data.gotras.length,
    people: data.people.length,
    family_audit_log: data.family_audit_log.length,
  };
  if (dryRun) {
    console.log('Dry run passed. No database connection or writes were made.');
    console.log(JSON.stringify({ inputPath, counts }, null, 2));
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before importing.');

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.suppress_audit', 'true', true)");
    for (const caste of data.castes) {
      await insertRecord(client, 'castes', caste,
        ['id', 'name_hi', 'name_en', 'created_at'],
        ['name_hi', 'name_en']);
    }
    for (const gotra of data.gotras) {
      await insertRecord(client, 'gotras', gotra,
        ['id', 'caste_id', 'name_hi', 'name_en', 'created_at'],
        ['caste_id', 'name_hi', 'name_en']);
    }
    const people = data.people.slice().sort((a, b) => a.generation - b.generation || a.id - b.id);
    for (const person of people) {
      await insertRecord(client, 'people', person,
        ['id', 'gotra_id', 'father_id', 'name_hi', 'name_en', 'generation', 'tree_no', 'notes', 'created_at'],
        ['gotra_id', 'father_id', 'name_hi', 'name_en', 'generation', 'tree_no', 'notes']);
    }
    for (const entry of data.family_audit_log) await importAudit(client, entry);
    await resetIdentity(client, 'castes');
    await resetIdentity(client, 'gotras');
    await resetIdentity(client, 'people');

    const actual = {};
    for (const table of Object.keys(counts)) {
      const { rows } = await client.query('SELECT count(*)::bigint AS count FROM ' + table);
      actual[table] = Number(rows[0].count);
    }
    await client.query('COMMIT');
    console.log('Firestore import committed. Existing destination rows were preserved.');
    console.log(JSON.stringify({ importedSourceCounts: counts, destinationCountsAfterImport: actual }, null, 2));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await getPool().end();
  }
}

main().catch(error => {
  console.error('Firestore import failed:', error.message);
  process.exitCode = 1;
});
