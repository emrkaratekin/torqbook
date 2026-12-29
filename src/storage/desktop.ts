import { RuleError } from '../core/rules';
import type { RuleCode } from '../core/rules';
import type { AppStorage } from './index';

export type Reply = { ok: true; value: unknown } | { ok: false; code: RuleCode | 'storage'; params?: Record<string, string> };
export interface DesktopBridge {
  invoke(channel: string, ...args: unknown[]): Promise<Reply>;
}
declare global {
  interface Window {
    torqbook?: DesktopBridge;
  }
}

export function createDesktopStorage(bridge: DesktopBridge): AppStorage {
  async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
    const r = await bridge.invoke(channel, ...args);
    if (r.ok) return r.value as T;
    throw r.code === 'storage' ? new Error('storage') : new RuleError(r.code, r.params);
  }
  return {
    kind: 'desktop',
    load: () => call('load'),
    run: (name, input) => call('run', name, input),
    loadSample: (input) => call('loadSample', input),
    clear: () => call('clear'),
    savePhoto: (data) => call('savePhoto', data),
    photoUrl: async (id) => `torqbook://photo/${id}`,
    exportBackup: () => call('exportBackup'),
    importBackup: () => call('importBackup'),
    saveText: (name, text) => call('saveText', name, text),
    openFolder: () => call('openFolder'),
    onChange: () => () => {},
  };
}
