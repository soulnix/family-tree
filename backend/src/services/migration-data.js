function positiveId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new Error(label + ' must be a positive safe integer.');
  return id;
}

function assertUniqueIds(rows, label) {
  const ids = new Set();
  rows.forEach(row => {
    row.id = positiveId(row.id, label + '.id');
    if (ids.has(row.id)) throw new Error('Duplicate ' + label + ' ID: ' + row.id);
    ids.add(row.id);
  });
  return ids;
}

function requireName(record, label) {
  if (typeof record.name_hi !== 'string' || !record.name_hi.trim()) {
    throw new Error(label + '.name_hi is required.');
  }
}

function validateMigrationData(data) {
  if (!data || typeof data !== 'object') throw new Error('Migration file must contain an object.');
  const castes = data.castes || [];
  const gotras = data.gotras || [];
  const people = data.people || [];
  const audit = data.family_audit_log || [];
  if (![castes, gotras, people, audit].every(Array.isArray)) {
    throw new Error('Migration collections must be arrays.');
  }

  const casteIds = assertUniqueIds(castes, 'caste');
  const gotraIds = assertUniqueIds(gotras, 'gotra');
  const personIds = assertUniqueIds(people, 'person');
  castes.forEach(caste => requireName(caste, 'caste'));
  gotras.forEach(gotra => {
    requireName(gotra, 'gotra');
    gotra.caste_id = positiveId(gotra.caste_id, 'gotra.caste_id');
    if (!casteIds.has(gotra.caste_id)) throw new Error('Gotra references missing caste ' + gotra.caste_id);
  });
  const personById = new Map(people.map(person => [person.id, person]));
  people.forEach(person => {
    requireName(person, 'person');
    person.gotra_id = positiveId(person.gotra_id, 'person.gotra_id');
    person.generation = positiveId(person.generation, 'person.generation');
    if (!gotraIds.has(person.gotra_id)) throw new Error('Person references missing gotra ' + person.gotra_id);
    if (person.father_id !== null && person.father_id !== undefined) {
      person.father_id = positiveId(person.father_id, 'person.father_id');
      if (!personIds.has(person.father_id)) throw new Error('Person references missing father ' + person.father_id);
    } else {
      person.father_id = null;
    }

    const seen = new Set([person.id]);
    let ancestor = person;
    while (ancestor.father_id !== null) {
      if (seen.has(ancestor.father_id)) throw new Error('Family cycle detected at person ' + ancestor.father_id);
      seen.add(ancestor.father_id);
      ancestor = personById.get(ancestor.father_id);
    }
    if (person.father_id === null) {
      if (person.generation !== 1) throw new Error('Root person ' + person.id + ' must have generation 1.');
    } else {
      const father = personById.get(person.father_id);
      if (Number(father.gotra_id) !== person.gotra_id ||
          Number(father.generation) + 1 !== person.generation) {
        throw new Error('Person ' + person.id + ' has inconsistent father lineage.');
      }
    }
  });

  return { castes, gotras, people, family_audit_log: audit };
}

export { validateMigrationData };
