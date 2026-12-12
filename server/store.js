import fs from 'node:fs';
import path from 'node:path';
import { createSeedState } from './seed.js';

export class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = null;
  }

  load() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        const seed = createSeedState();
        this.state = {
          config: { ...seed.config, ...(parsed.config || {}) },
          accounts: parsed.accounts?.length ? parsed.accounts : seed.accounts,
          contacts: Array.isArray(parsed.contacts) ? parsed.contacts : seed.contacts,
          sessions: parsed.sessions || {},
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
          incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
          journeys: Array.isArray(parsed.journeys) ? parsed.journeys : [],
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
        return this.state;
      } catch {
        // Corrupted file fallback to clean seed
      }
    }
    this.state = createSeedState();
    this.save();
    return this.state;
  }

  save() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  reset() {
    this.state = createSeedState();
    this.save();
    return this.state;
  }
}
