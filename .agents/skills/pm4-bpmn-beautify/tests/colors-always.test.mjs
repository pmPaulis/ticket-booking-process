import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { beautify, layoutFailureSalvagePolicy, layoutSpacing, parse, NS } from '../scripts/beautify.mjs';

const collaboration = readFileSync(
  fileURLToPath(new URL('./fixtures/collaboration.bpmn', import.meta.url)),
  'utf8',
);

function countPmColor(xml) {
  return (xml.match(/pm:color="/g) || []).length;
}

test('professional theme always stamps pm:color on auto layout success', async () => {
  const result = await beautify(collaboration, { spacing: 'compact' });
  assert.ok(countPmColor(result.xml) > 0);
  assert.ok(
    Array.from(parse(result.xml).getElementsByTagNameNS(NS.bpmn, '*'))
      .some(n => n.getAttributeNS(NS.pm, 'color')),
  );
});

test('professional theme stamps pm:color on compact collaboration layout', async () => {
  const result = await beautify(collaboration, { routingGridLimit: 1024, spacing: 'compact' });
  assert.ok(countPmColor(result.xml) > 0);
});

test('preserve layout still paints professional colors (model without DI)', async () => {
  const result = await beautify(collaboration, { layout: 'preserve', theme: 'professional' });
  assert.ok(countPmColor(result.xml) > 0);
  assert.ok(result.xml.includes('pm:color='));
});

test('invalid BPMN still fails before color-only output', async () => {
  const xml = `<b:definitions xmlns:b="${NS.bpmn}" id="d" targetNamespace="t"><b:process id="p"><b:task id="a"/><b:sequenceFlow id="f" sourceRef="a" targetRef="missing"/></b:process></b:definitions>`;
  await assert.rejects(beautify(xml), /sequence flow/);
});

test('layoutSpacing elkPadding uses ELK top= bottom= syntax', () => {
  for (const key of ['compact', 'comfortable']) {
    const pad = layoutSpacing[key].elkPadding;
    assert.match(pad, /^\[(\w+=\d+,){3}\w+=\d+\]$/);
    assert.ok(!pad.includes(':'), `${key} elkPadding must not use colon separators`);
  }
});

test('layoutFailureSalvagePolicy: coarsen-fallback salvages, fail does not', () => {
  const base = { layout: 'auto' };
  assert.equal(layoutFailureSalvagePolicy({ ...base, largeDiagram: 'coarsen-fallback' }), true);
  assert.equal(layoutFailureSalvagePolicy({ ...base, largeDiagram: 'fail' }), false);
  assert.equal(layoutFailureSalvagePolicy({ layout: 'preserve', largeDiagram: 'coarsen-fallback' }), false);
});

test('unknown lane ref in subprocess fails validation before layout', async () => {
  const xml = `<b:definitions xmlns:b="${NS.bpmn}" id="d" targetNamespace="t"><b:process id="p">
    <b:subProcess id="s"><b:laneSet id="ls"><b:lane id="l"><b:flowNodeRef>nope</b:flowNodeRef></b:lane></b:laneSet>
      <b:task id="t"/></b:subProcess></b:process></b:definitions>`;
  await assert.rejects(beautify(xml), /unknown/);
});