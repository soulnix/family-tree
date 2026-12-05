import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(configDir, '..', '..');
const projectDir = path.resolve(backendDir, '..');

dotenv.config({ path: path.join(projectDir, '.env.local') });
dotenv.config({ path: path.join(backendDir, '.env') });

