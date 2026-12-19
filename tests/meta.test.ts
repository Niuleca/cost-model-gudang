import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { APP_NAME, APP_VERSION } from '../src/core/meta';

describe('meta', () => {
  it('versi dan nama sama dengan package.json', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_NAME).toBe(pkg.productName);
  });
});
