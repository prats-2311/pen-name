import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

describe('app icons', () => {
  for (const page of ['index.html', 'eval.html']) {
    it(`${page} links the favicon and the home-screen icon`, () => {
      const html = readFileSync(page, 'utf8');
      expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/favicon.svg"/);
      expect(html).toMatch(/<link rel="apple-touch-icon" href="\/apple-touch-icon.png"/);
    });
  }
  it('the icon files exist', () => {
    expect(existsSync('public/favicon.svg')).toBe(true);
    expect(existsSync('public/apple-touch-icon.png')).toBe(true);
    expect(existsSync('ios/PenName/Assets.xcassets/AppIcon.appiconset/AppIcon.png')).toBe(true);
  });
});
