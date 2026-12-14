import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coarsenGridAxes, compressOrthogonalRoute, DEFAULT_ROUTING_GRID_LIMIT, isLayoutRoutingError, route, simplifyOrthogonalPath } from '../scripts/routing.mjs';

test('isLayoutRoutingError matches beautify fallback cases', () => {
  assert.equal(isLayoutRoutingError(new Error('No obstacle-free orthogonal route found; retain the input layout.')), true);
  assert.equal(isLayoutRoutingError(new Error('Routing grid too large; use --layout preserve.')), true);
  assert.equal(isLayoutRoutingError(new Error('No free space for a flow label')), true);
  assert.equal(isLayoutRoutingError(new Error('Unsupported DI shape')), false);
});

test('simplifyOrthogonalPath removes collinear middles', () => {
  const points = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 }];
  assert.deepEqual(simplifyOrthogonalPath(points), [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 }]);
});

test('route prefers minimal L-path over grid search', () => {
  const source = { x: 20, y: 20, width: 100, height: 80 };
  const target = { x: 320, y: 220, width: 100, height: 80 };
  const bounds = { x: 0, y: 0, width: 500, height: 400 };
  const obstacles = [source, target];
  const points = route(source, target, obstacles, bounds, { direction: 'LR' });
  assert.ok(points.length <= 5, `expected at most one bend plus ports, got ${points.length}`);
});

test('compressOrthogonalRoute drops redundant interior points', () => {
  const points = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }, { x: 5, y: 20 }, { x: 20, y: 20 }];
  const compressed = compressOrthogonalRoute(points, []);
  assert.equal(compressed.length, 4);
  assert.deepEqual(compressed, [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 20 }, { x: 20, y: 20 }]);
});

test('coarsenGridAxes reduces cell count under limit', () => {
  const xs = Array.from({ length: 600 }, (_, i) => i * 10);
  const ys = Array.from({ length: 600 }, (_, i) => i * 10);
  assert.ok(xs.length * ys.length > DEFAULT_ROUTING_GRID_LIMIT);
  const { xs: cx, ys: cy, coarsened } = coarsenGridAxes(xs, ys, DEFAULT_ROUTING_GRID_LIMIT);
  assert.equal(coarsened, true);
  assert.ok(cx.length * cy.length <= DEFAULT_ROUTING_GRID_LIMIT);
});

test('coarsening avoids routing grid too large with many prior tracks', () => {
  const source = { x: 10, y: 10, width: 80, height: 60 };
  const target = { x: 3800, y: 2800, width: 80, height: 60 };
  const bounds = { x: 0, y: 0, width: 4000, height: 3000 };
  const obstacles = [{ x: 1200, y: 900, width: 100, height: 80 }];
  const previous = Array.from({ length: 220 }, (_, i) => {
    const y = 30 + i * 12;
    return [{ x: 40, y }, { x: 3960, y }];
  });
  try {
    route(source, target, obstacles, bounds, { direction: 'LR', previous, routingGridLimit: DEFAULT_ROUTING_GRID_LIMIT });
  } catch (error) {
    assert.ok(!String(error.message).includes('Routing grid too large'), error.message);
  }
});