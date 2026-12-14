import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutSpacing } from '../scripts/beautify.mjs';
import { packCrossBand } from '../scripts/swimlanes.mjs';

test('packCrossBand aligns sequential lane node centers in LR layout', () => {
  const nodes = [
    { id: 'a', x: 40, y: 120, width: 150, height: 80, labels: [] },
    { id: 'b', x: 260, y: 40, width: 150, height: 80, labels: [] },
    { id: 'c', x: 480, y: 200, width: 50, height: 50, labels: [] },
  ];
  const horizontal = true;
  const cross = 'y';
  const crossSize = 'height';
  function occupied(n) {
    return { min: 0, max: n[crossSize] };
  }
  function crossExtent(n) {
    return { min: n[cross], max: n[cross] + n[crossSize], span: n[crossSize] };
  }
  packCrossBand(nodes, 'LR', layoutSpacing.comfortable, occupied, crossExtent);
  const centers = nodes.map(n => n.y + n.height / 2);
  assert.ok(Math.max(...centers) - Math.min(...centers) < 2, `expected shared row, centers=${centers.join()}`);
});
