import * as family from '../services/family.service.js';
import { casteInput, pathId } from '../validators/family.validators.js';

async function list(req, res) {
  res.json({ data: await family.getCastes() });
}

async function create(req, res) {
  res.status(201).json({ data: await family.createCaste(req.user, casteInput(req.body)) });
}

async function remove(req, res) {
  await family.deleteCaste(req.user, pathId(req.params.id, 'id'));
  res.status(204).end();
}

export { create, list, remove };
