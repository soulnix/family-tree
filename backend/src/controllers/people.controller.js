import * as family from '../services/family.service.js';
import { pathId, personInput, positiveId, requireObject } from '../validators/family.validators.js';
import { AppError } from '../middleware/errorHandler.js';

async function list(req, res) {
  if (req.query.all === 'true') {
    return res.json({ data: await family.getAllPeople() });
  }
  if (req.query.gotraId !== undefined) {
    const gotraId = positiveId(req.query.gotraId, 'gotraId');
    return res.json({ data: await family.getPeopleByGotra(gotraId) });
  }
  throw new AppError(400, 'GOTRA_REQUIRED', 'Provide gotraId to list public family records.');
}

async function get(req, res) {
  res.json({ data: await family.getPerson(pathId(req.params.id, 'id')) });
}

async function search(req, res) {
  res.json({ data: await family.searchPeople(req.query.q) });
}

async function create(req, res) {
  res.status(201).json({ data: await family.createPerson(req.user, personInput(req.body)) });
}

async function update(req, res) {
  res.json({
    data: await family.updatePerson(
      req.user,
      pathId(req.params.id, 'id'),
      personInput(req.body)
    ),
  });
}

async function reassignChildren(req, res) {
  const body = requireObject(req.body);
  const oldFatherId = positiveId(body.old_father_id, 'old_father_id');
  const newFatherId = body.new_father_id === null || body.new_father_id === ''
    ? null
    : positiveId(body.new_father_id, 'new_father_id');
  res.json({ data: await family.reassignChildren(req.user, oldFatherId, newFatherId) });
}

async function remove(req, res) {
  await family.deletePerson(req.user, pathId(req.params.id, 'id'));
  res.status(204).end();
}

export { create, get, list, reassignChildren, remove, search, update };
