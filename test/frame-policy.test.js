import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAncestors } from '../frame-policy.js';

test('permite el portafolio local sin permitir todos los sitios', () => {
  const sources = frameAncestors().split(' ');
  assert.deepEqual(sources, ["'self'", 'http://localhost:3000', 'http://127.0.0.1:3000']);
  assert.ok(!sources.includes('*'));
  assert.ok(!sources.includes("'none'"));
});
test('añade solo orígenes públicos explícitos y elimina duplicados', () => {
  assert.equal(frameAncestors('https://portfolio.example/, https://portfolio.example, https://other.example:8443').split(' ').length, 5);
  assert.ok(frameAncestors('https://portfolio.example').endsWith('https://portfolio.example'));
});
test('rechaza rutas, comodines y valores que podrían ampliar la política', () => {
  for (const value of ['*', 'https://*.example', 'javascript:alert(1)', "https://example.com; default-src *", 'https://user:pass@example.com', 'https://example.com/path', 'https://example.com/?x=1', 'https://example.com/#x']) {
    assert.throws(() => frameAncestors(value), /PORTFOLIO_ORIGINS/);
  }
});
