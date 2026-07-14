export const RECTANGULAR_WRAP_PREFERENCE_KEY = "lattice:rectangular-text-wrap";

export function readRectangularWrapPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(RECTANGULAR_WRAP_PREFERENCE_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeRectangularWrapPreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECTANGULAR_WRAP_PREFERENCE_KEY, String(enabled));
  } catch {
    // The editor remains usable when storage is unavailable or blocked.
  }
}
