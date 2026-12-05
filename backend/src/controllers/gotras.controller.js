import * as family from '../services/family.service.js';
import { gotraInput, pathId } from '../validators/family.validators.js';

async function list(req, res) {
  const casteId = req.query.casteId === undefined
    ? null
    : pathId(req.query.casteId, 'casteId');
  res.json({ data: await family.getGotras(casteId) });
}

async function get(req, res) {
  res.json({ data: await family.getGotra(pathId(req.params.id, 'id')) });
}

async function listForCaste(req, res) {
  res.json({ data: await family.getGotras(pathId(req.params.casteId, 'casteId')) });
}

async function create(req, res) {
  res.status(201).json({ data: await family.createGotra(req.user, gotraInput(req.body)) });
}

async function remove(req, res) {
  await family.deleteGotra(req.user, pathId(req.params.id, 'id'));
  res.status(204).end();
}

export { create, get, list, listForCaste, remove };
