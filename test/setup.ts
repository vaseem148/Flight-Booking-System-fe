// Tests run in Node. A browser's storage is a map with a limit.
import { vi } from 'vitest';

export class Storage {
  kept = new Map<string, string>();
  room = Infinity;
  getItem = (name: string) => this.kept.get(name) ?? null;
  setItem = (name: string, value: string) => {
    if (value.length > this.room) throw new DOMException('full', 'QuotaExceededError');
    this.kept.set(name, value);
  };
}
vi.stubGlobal('localStorage', new Storage());
vi.stubGlobal('sessionStorage', new Storage());
