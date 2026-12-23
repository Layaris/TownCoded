import { expect, test } from 'vitest';
import { CHANGELOG } from '../src/changelog';

const files = Object.keys(import.meta.glob('../src/news/*.ts'));

test('every entry of the news is complete and has its own id', () => {
  expect(new Set(CHANGELOG.map((r) => r.id)).size).toBe(CHANGELOG.length);
  for (const r of CHANGELOG) {
    expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(r.en.items.length, r.id).toBe(r.it.items.length);
  }
});

test('the files of the news start with day and time, so the newest is first', () => {
  for (const name of files) expect(name).toMatch(/\/\d{4}-\d\d-\d\d-\d{4}-[a-z0-9-]+\.ts$/);
});

test('the page knows which one is the newest without downloading them', () => {
  expect(__NEWS_ID__).toBe(CHANGELOG[0]!.id);
});
