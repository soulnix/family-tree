import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMigrationData } from '../src/services/migration-data.js';

test('allows repeated caste and gotra names as separate IDs', () => {
  const result = validateMigrationData({
    castes: [
      { id: 1, name_hi: 'कुशवाहा' },
      { id: 2, name_hi: 'कुशवाहा' },
    ],
    gotras: [
      { id: 1, caste_id: 1, name_hi: 'एक' },
      { id: 2, caste_id: 1, name_hi: 'एक' },
    ],
    people: [],
    family_audit_log: [],
  });
  assert.equal(result.castes.length, 2);
  assert.equal(result.gotras.length, 2);
});

test('rejects missing parent references and family cycles', () => {
  assert.throws(() => validateMigrationData({
    castes: [{ id: 1, name_hi: 'जाति' }],
    gotras: [{ id: 1, caste_id: 9, name_hi: 'गोत्र' }],
    people: [],
  }), /missing caste/);

  assert.throws(() => validateMigrationData({
    castes: [{ id: 1, name_hi: 'जाति' }],
    gotras: [{ id: 1, caste_id: 1, name_hi: 'गोत्र' }],
    people: [
      { id: 1, name_hi: 'एक', gotra_id: 1, father_id: 2, generation: 2 },
      { id: 2, name_hi: 'दो', gotra_id: 1, father_id: 1, generation: 2 },
    ],
  }), /cycle/);
});
