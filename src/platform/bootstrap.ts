import { Capacitor } from '@capacitor/core';
import { createMobileKinetixApi } from './mobileApi';

/**
 * Installs the Capacitor mobile platform adapter ONLY when Electron's preload
 * bridge (`window.kinetix`) is not present. Leaves Desktop Electron 100% untouched.
 */
export function bootstrapPlatform(): void {
  if (typeof window !== 'undefined' && !window.kinetix) {
    window.kinetix = createMobileKinetixApi();
  }
}

export function isMobilePlatform(): boolean {
  return Capacitor.isNativePlatform();
}
