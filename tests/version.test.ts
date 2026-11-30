import { describe, expect, it } from 'vitest';
import { versionLabel } from '../src/desktop/version';

describe('desktop version label', () => {
  it('shows a release as its plain version', () => {
    expect(versionLabel('1.4.0')).toBe('1.4.0');
    expect(versionLabel(' 1.4.0 ')).toBe('1.4.0');
  });

  it('marks every other build as a test build', () => {
    expect(versionLabel('1.4.0+41160df')).toBe('1.4.0+41160df (test build)');
    expect(versionLabel('1.4.0+41160df.modified')).toBe('1.4.0+41160df.modified (test build)');
    expect(versionLabel('1.4.0+source')).toBe('1.4.0+source (test build)');
  });

  it('names a build without a version', () => {
    expect(versionLabel('')).toBe('development build');
    expect(versionLabel('dev')).toBe('development build');
  });
});
