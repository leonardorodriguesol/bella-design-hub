import type { DesktopBridge } from '../../../shared/src/desktop'

declare global {
  interface Window {
    desktop?: DesktopBridge
  }
}

/** Indefinido no navegador, em desenvolvimento. */
export const getDesktop = () => window.desktop
