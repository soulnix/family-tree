import * as family from '../services/family.service.js';

async function list(req, res) {
  res.json({ data: await family.getStats() });
}

export { list };
