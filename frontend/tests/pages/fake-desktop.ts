import { vi } from 'vitest'

import type { DesktopBridge, UpdateState } from '../../../shared/src/desktop'

/** O programa de mentira, com `sendUpdate` para simular os avisos dele. */
export function fakeDesktop() {
  const listeners = new Set<(update: UpdateState | null) => void>()
  return {
    exportBackup: vi.fn(),
    restoreBackup: vi.fn(),
    downloadUpdate: vi.fn(),
    installUpdate: vi.fn(),
    onUpdate: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    sendUpdate: (update: UpdateState | null) => listeners.forEach((listener) => listener(update)),
  } satisfies DesktopBridge & { sendUpdate: unknown }
}
