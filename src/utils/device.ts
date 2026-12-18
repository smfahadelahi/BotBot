/**
 * Human-readable label for the device the app is running on.
 * Falls back to a generic label when the platform doesn't report a model
 * (web, emulators, restricted environments) — never a hardcoded marketing
 * name like "Pixel 9".
 *
 * `expo-device` is required lazily: loading it at import time drags in
 * native module setup (which, under jest, can replace `global.fetch` and
 * break unrelated tests). The label itself has no import-time side effects.
 */

export function deviceLabel(): string {
  try {
    const Device = require('expo-device') as typeof import('expo-device');
    const model = typeof Device.modelName === 'string' ? Device.modelName.trim() : '';
    if (model && model.toLowerCase() !== 'unknown') return model;
    const brand = typeof Device.brand === 'string' ? Device.brand.trim() : '';
    if (brand && brand.toLowerCase() !== 'unknown') return `${brand} device`;
  } catch {
    // Native module unavailable (tests, partial installs) — generic label.
  }
  return 'this device';
}
