import test from 'node:test';
import assert from 'node:assert/strict';
import { casteInput, gotraInput, personInput } from '../src/validators/family.validators.js';

test('validates required names and numeric relationships', () => {
  assert.deepEqual(casteInput({ name_hi: ' जाति ', name_en: '' }), {
    name_hi: 'जाति',
    name_en: null,
  });
  assert.deepEqual(gotraInput({ caste_id: '3', name_hi: 'गोत्र' }), {
    caste_id: 3,
    name_hi: 'गोत्र',
    name_en: null,
  });
  assert.throws(() => casteInput({ name_hi: ' ' }), /name_hi is required/);
  assert.throws(() => gotraInput({ caste_id: 0, name_hi: 'गोत्र' }), /positive integer/);
});

test('normalizes root-person relationships and ignores client-supplied lineage', () => {
  assert.deepEqual(personInput({
    name_hi: 'पूर्वज',
    gotra_id: '4',
    father_id: null,
    generation: 99,
  }), {
    name_hi: 'पूर्वज',
    name_en: null,
    father_id: null,
    gotra_id: 4,
    tree_no: null,
    notes: null,
  });
  assert.throws(() => personInput({ name_hi: ' ', gotra_id: 1 }), /name_hi is required/);
});
