import { AppError } from '../middleware/errorHandler.js';

function positiveId(value, field) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError(400, 'INVALID_ID', field + ' must be a positive integer.');
  }
  return id;
}

function nullableId(value, field) {
  if (value === null || value === undefined || value === '') return null;
  return positiveId(value, field);
}

function text(value, field, options) {
  const settings = options || {};
  if (value === null || value === undefined) {
    if (settings.optional) return null;
    throw new AppError(400, 'INVALID_FIELD', field + ' is required.');
  }
  if (typeof value !== 'string') throw new AppError(400, 'INVALID_FIELD', field + ' must be text.');
  const result = value.trim();
  if (!settings.optional && !result) throw new AppError(400, 'INVALID_FIELD', field + ' is required.');
  if (result.length > settings.max) throw new AppError(400, 'INVALID_FIELD', field + ' is too long.');
  return result || null;
}

function requireObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_BODY', 'A JSON object is required.');
  }
  return body;
}

function casteInput(body) {
  const value = requireObject(body);
  return {
    name_hi: text(value.name_hi, 'name_hi', { max: 200 }),
    name_en: text(value.name_en, 'name_en', { max: 200, optional: true }),
  };
}

function gotraInput(body) {
  const value = requireObject(body);
  return {
    caste_id: positiveId(value.caste_id, 'caste_id'),
    name_hi: text(value.name_hi, 'name_hi', { max: 200 }),
    name_en: text(value.name_en, 'name_en', { max: 200, optional: true }),
  };
}

function personInput(body) {
  const value = requireObject(body);
  return {
    name_hi: text(value.name_hi, 'name_hi', { max: 200 }),
    name_en: text(value.name_en, 'name_en', { max: 200, optional: true }),
    father_id: nullableId(value.father_id, 'father_id'),
    gotra_id: positiveId(value.gotra_id, 'gotra_id'),
    tree_no: text(value.tree_no, 'tree_no', { max: 100, optional: true }),
    notes: text(value.notes, 'notes', { max: 4000, optional: true }),
  };
}

function pathId(value, field) {
  return positiveId(value, field);
}

export { casteInput, gotraInput, pathId, personInput, positiveId, requireObject };
