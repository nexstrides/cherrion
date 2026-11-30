// How the desktop app names its build (from desktop/build.py). A release is the plain version (1.4.0,
// built from the v1.4.0 tag). Any other build carries what it was built from after a "+": a commit
// (1.4.0+41160df, also ".modified" for uncommitted changes) or "source" (run from the source folder).

/** The version as shown to people, e.g. "1.4.0" or "1.4.0+41160df (test build)". */
export function versionLabel(version: string): string {
  const v = version.trim();
  if (!v || v === 'dev') return 'development build';
  return v.includes('+') ? `${v} (test build)` : v;
}
