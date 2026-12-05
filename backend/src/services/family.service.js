import { getPool } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

const NUMERIC_FIELDS = ['id', 'caste_id', 'gotra_id', 'father_id', 'generation', 'row_id'];

function normalize(row) {
  if (!row) return row;
  const result = Object.assign({}, row);
  NUMERIC_FIELDS.forEach(field => {
    if (result[field] !== null && result[field] !== undefined) result[field] = Number(result[field]);
  });
  return result;
}

async function withTransaction(user, callback) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "SELECT set_config('app.actor_id', $1, true), set_config('app.actor_email', $2, true)",
      [String(user.uid), user.email || '']
    );
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getCastes() {
  const { rows } = await getPool().query('SELECT id, name_hi, name_en, created_at FROM castes ORDER BY id');
  return rows.map(normalize);
}

async function createCaste(user, value) {
  return withTransaction(user, async client => {
    const { rows } = await client.query(
      'INSERT INTO castes(name_hi, name_en) VALUES ($1, $2) RETURNING id, name_hi, name_en, created_at',
      [value.name_hi, value.name_en]
    );
    return normalize(rows[0]);
  });
}

async function deleteCaste(user, id) {
  return withTransaction(user, async client => {
    const gotras = await client.query('SELECT 1 FROM gotras WHERE caste_id = $1 LIMIT 1', [id]);
    if (gotras.rowCount) throw new AppError(409, 'CASTE_HAS_GOTRAS', 'Delete its gotras before deleting this caste.');
    const result = await client.query('DELETE FROM castes WHERE id = $1', [id]);
    if (!result.rowCount) throw new AppError(404, 'CASTE_NOT_FOUND', 'Caste not found.');
  });
}

async function getGotras(casteId) {
  const sql = 'SELECT id, caste_id, name_hi, name_en, created_at FROM gotras';
  const values = casteId === null
    ? await getPool().query(sql + ' ORDER BY id')
    : await getPool().query(sql + ' WHERE caste_id = $1 ORDER BY id', [casteId]);
  return values.rows.map(normalize);
}

async function getGotra(id) {
  const { rows } = await getPool().query(
    'SELECT id, caste_id, name_hi, name_en, created_at FROM gotras WHERE id = $1',
    [id]
  );
  if (!rows.length) throw new AppError(404, 'GOTRA_NOT_FOUND', 'Gotra not found.');
  return normalize(rows[0]);
}

async function createGotra(user, value) {
  return withTransaction(user, async client => {
    const caste = await client.query('SELECT id FROM castes WHERE id = $1', [value.caste_id]);
    if (!caste.rowCount) throw new AppError(404, 'CASTE_NOT_FOUND', 'Caste not found.');
    const { rows } = await client.query(
      'INSERT INTO gotras(caste_id, name_hi, name_en) VALUES ($1, $2, $3) RETURNING id, caste_id, name_hi, name_en, created_at',
      [value.caste_id, value.name_hi, value.name_en]
    );
    return normalize(rows[0]);
  });
}

async function deleteGotra(user, id) {
  return withTransaction(user, async client => {
    const people = await client.query('SELECT 1 FROM people WHERE gotra_id = $1 LIMIT 1', [id]);
    if (people.rowCount) throw new AppError(409, 'GOTRA_HAS_PEOPLE', 'Delete its people before deleting this gotra.');
    const result = await client.query('DELETE FROM gotras WHERE id = $1', [id]);
    if (!result.rowCount) throw new AppError(404, 'GOTRA_NOT_FOUND', 'Gotra not found.');
  });
}

async function getPeopleByGotra(gotraId) {
  const { rows } = await getPool().query(
    'SELECT * FROM people WHERE gotra_id = $1 ORDER BY generation, id',
    [gotraId]
  );
  return rows.map(normalize);
}

async function getAllPeople() {
  const { rows } = await getPool().query('SELECT * FROM people ORDER BY id');
  return rows.map(normalize);
}

async function getPerson(id) {
  const { rows } = await getPool().query('SELECT * FROM people WHERE id = $1', [id]);
  if (!rows.length) throw new AppError(404, 'PERSON_NOT_FOUND', 'Person not found.');
  return normalize(rows[0]);
}

async function searchPeople(rawTerm) {
  const term = String(rawTerm || '').trim();
  if (term.length < 2) return [];
  if (term.length > 100) throw new AppError(400, 'SEARCH_TOO_LONG', 'Search text must be 100 characters or fewer.');
  const escapedTerm = term.replace(/[\\%_]/g, '\\$&');
  const pattern = '%' + escapedTerm + '%';
  const { rows } = await getPool().query(
    `SELECT
       p.*,
       f.id AS father_id_join,
       f.name_hi AS father_name_hi,
       f.name_en AS father_name_en,
       f.father_id AS grandfather_id,
       gf.name_hi AS grandfather_name_hi,
       gf.name_en AS grandfather_name_en
     FROM people p
     LEFT JOIN people f ON f.id = p.father_id
     LEFT JOIN people gf ON gf.id = f.father_id
     WHERE p.name_hi ILIKE $1 ESCAPE E'\\\\'
        OR COALESCE(p.name_en, '') ILIKE $1 ESCAPE E'\\\\'
     ORDER BY p.name_hi, p.id
     LIMIT 50`,
    [pattern]
  );

  return rows.map(row => {
    const result = normalize(row);
    result.father = row.father_id_join === null ? null : {
      id: Number(row.father_id_join),
      name_hi: row.father_name_hi,
      name_en: row.father_name_en,
      father_id: row.grandfather_id === null ? null : Number(row.grandfather_id),
    };
    result.grandfather = row.grandfather_id === null ? null : {
      id: Number(row.grandfather_id),
      name_hi: row.grandfather_name_hi,
      name_en: row.grandfather_name_en,
    };
    delete result.father_id_join;
    delete result.father_name_hi;
    delete result.father_name_en;
    delete result.grandfather_id;
    delete result.grandfather_name_hi;
    delete result.grandfather_name_en;
    return result;
  });
}

async function getStats() {
  const { rows } = await getPool().query('SELECT id, gotra_id, generation FROM people ORDER BY id');
  return rows.map(normalize);
}

async function getAudit() {
  const { rows } = await getPool().query(
    `SELECT actor_email, actor_id, operation, table_name, row_id, old_data, new_data, created_at
       FROM family_audit_log
      ORDER BY created_at DESC, id DESC
      LIMIT 50`
  );
  return rows.map(normalize);
}

async function createPerson(user, value) {
  return withTransaction(user, async client => {
    if (value.father_id === null) {
      const gotra = await client.query('SELECT id FROM gotras WHERE id = $1 FOR KEY SHARE', [value.gotra_id]);
      if (!gotra.rowCount) throw new AppError(404, 'GOTRA_NOT_FOUND', 'Gotra not found.');
    } else {
      const father = await client.query('SELECT id FROM people WHERE id = $1 FOR KEY SHARE', [value.father_id]);
      if (!father.rowCount) throw new AppError(404, 'FATHER_NOT_FOUND', 'Father not found.');
    }
    const { rows } = await client.query(
      `INSERT INTO people(name_hi, name_en, father_id, gotra_id, generation, tree_no, notes)
       VALUES ($1, $2, $3, $4, 1, $5, $6)
       RETURNING *`,
      [value.name_hi, value.name_en, value.father_id, value.gotra_id, value.tree_no, value.notes]
    );
    return normalize(rows[0]);
  });
}

async function updatePerson(user, id, value) {
  return withTransaction(user, async client => {
    if (value.father_id === null) {
      const gotra = await client.query('SELECT id FROM gotras WHERE id = $1 FOR KEY SHARE', [value.gotra_id]);
      if (!gotra.rowCount) throw new AppError(404, 'GOTRA_NOT_FOUND', 'Gotra not found.');
    } else {
      const father = await client.query('SELECT id FROM people WHERE id = $1 FOR KEY SHARE', [value.father_id]);
      if (!father.rowCount) throw new AppError(404, 'FATHER_NOT_FOUND', 'Father not found.');
    }
    const { rows } = await client.query(
      `UPDATE people
          SET name_hi = $2, name_en = $3, father_id = $4, gotra_id = $5,
              tree_no = $6, notes = $7
        WHERE id = $1
        RETURNING *`,
      [id, value.name_hi, value.name_en, value.father_id, value.gotra_id, value.tree_no, value.notes]
    );
    if (!rows.length) throw new AppError(404, 'PERSON_NOT_FOUND', 'Person not found.');
    return normalize(rows[0]);
  });
}

async function reassignChildren(user, oldFatherId, newFatherId) {
  return withTransaction(user, async client => {
    if (oldFatherId === newFatherId) {
      throw new AppError(400, 'SAME_FATHER', 'Choose a different parent.');
    }
    const oldFather = await client.query('SELECT id FROM people WHERE id = $1 FOR UPDATE', [oldFatherId]);
    if (!oldFather.rowCount) throw new AppError(404, 'PERSON_NOT_FOUND', 'Person not found.');
    if (newFatherId !== null) {
      const newFather = await client.query('SELECT id FROM people WHERE id = $1 FOR UPDATE', [newFatherId]);
      if (!newFather.rowCount) throw new AppError(404, 'FATHER_NOT_FOUND', 'New parent not found.');
    }

    const result = await client.query(
      'UPDATE people SET father_id = $1 WHERE father_id = $2 RETURNING id',
      [newFatherId, oldFatherId]
    );
    return { reassigned: result.rowCount };
  });
}

async function deletePerson(user, id) {
  return withTransaction(user, async client => {
    const children = await client.query('SELECT 1 FROM people WHERE father_id = $1 LIMIT 1', [id]);
    if (children.rowCount) throw new AppError(409, 'HAS_CHILDREN', 'Reassign or remove this person’s children first.');
    const result = await client.query('DELETE FROM people WHERE id = $1', [id]);
    if (!result.rowCount) throw new AppError(404, 'PERSON_NOT_FOUND', 'Person not found.');
  });
}

async function checkDatabase() {
  await getPool().query('SELECT 1');
  return true;
}

export {
  checkDatabase,
  createCaste,
  createGotra,
  createPerson,
  deleteCaste,
  deleteGotra,
  deletePerson,
  getAllPeople,
  getAudit,
  getCastes,
  getGotra,
  getGotras,
  getPeopleByGotra,
  getPerson,
  getStats,
  reassignChildren,
  searchPeople,
  updatePerson,
};
