import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  beautify, parse, semantics, NS,
} from '../scripts/beautify.mjs'; // eslint-disable-line import/extensions -- Node ESM requires the extension.
import { hits, route } from '../scripts/routing.mjs'; // eslint-disable-line import/extensions -- Node ESM requires the extension.

const collaboration = await readFile(new URL('./fixtures/collaboration.bpmn', import.meta.url), 'utf8');
const all = (node, ns, name) => Array.from(node.getElementsByTagNameNS(ns, name));
const contains = (a, b) => b.x >= a.x && b.y >= a.y
  && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
function geometry(doc) {
  return new Map(all(doc, NS.bpmndi, 'BPMNShape').map((shape) => {
    const bounds = all(shape, NS.dc, 'Bounds')[0];
    return [shape.getAttribute('bpmnElement'), {
      shape, ...Object.fromEntries(['x', 'y', 'width', 'height'].map((key) => [key, Number(bounds.getAttribute(key))])),
    }];
  }));
}

test('vertical collaboration lanes and pools declare orientation and contain visible members below headers', async () => {
  const result = await beautify(collaboration, { direction: 'TB', largeDiagram: 'fail' });
  const doc = parse(result.xml); const
    shapes = geometry(doc);
  assert.equal(semantics(doc), semantics(parse(collaboration)));
  assert.deepEqual(result.report.after.issues, []);
  all(doc, NS.bpmn, 'participant').forEach((participant) => {
    assert.equal(shapes.get(participant.getAttribute('id')).shape.getAttribute('isHorizontal'), 'false');
  });
  all(doc, NS.bpmn, 'lane').forEach((lane) => {
    const laneId = lane.getAttribute('id'); const
      box = shapes.get(laneId);
    assert.equal(box.shape.getAttribute('isHorizontal'), 'false', laneId);
    const content = { ...box, y: box.y + 32, height: box.height - 32 };
    Array.from(lane.childNodes).filter((node) => node.localName === 'flowNodeRef').forEach((ref) => {
      const nodeId = ref.textContent.trim();
      assert.ok(contains(content, shapes.get(nodeId)), `${nodeId} must stay inside ${laneId}`);
      all(doc, NS.bpmn, 'boundaryEvent').filter((node) => node.getAttribute('attachedToRef') === nodeId).forEach((boundary) => {
        assert.ok(contains(content, shapes.get(boundary.getAttribute('id'))));
      });
    });
  });
  const horizontal = await beautify(result.xml, { direction: 'LR', largeDiagram: 'fail' });
  const horizontalDoc = parse(horizontal.xml); const
    horizontalShapes = geometry(horizontalDoc);
  ['participant', 'lane'].forEach((type) => {
    all(horizontalDoc, NS.bpmn, type).forEach((node) => {
      assert.equal(horizontalShapes.get(node.getAttribute('id')).shape.getAttribute('isHorizontal'), 'true');
    });
  });
});

test('vertical branches align consecutive activities with different widths', async () => {
  const label = 'Validar documentos y verificar cumplimiento de requisitos administrativos y normativos de la solicitud de forma detallada, incluyendo antecedentes, información de contacto y documentación adicional para su resolución final';
  const nodes = `<b:startEvent id="start"/><b:parallelGateway id="split"/><b:task id="a1" name="Revisar solicitud"/><b:task id="a2" name="${label}"/><b:task id="b1" name="${label}"/><b:task id="b2" name="Confirmar datos"/><b:parallelGateway id="join"/><b:endEvent id="end"/>`;
  const pairs = [['s', 'start', 'split'], ['a', 'split', 'a1'], ['b', 'split', 'b1'], ['a12', 'a1', 'a2'], ['b12', 'b1', 'b2'], ['a3', 'a2', 'join'], ['b3', 'b2', 'join'], ['e', 'join', 'end']];
  const flows = pairs.map(([id, source, target]) => `<b:sequenceFlow id="${id}" sourceRef="${source}" targetRef="${target}"/>`).join('');
  const xml = `<b:definitions xmlns:b="${NS.bpmn}" id="d" targetNamespace="urn:columns"><b:process id="p">${nodes}${flows}</b:process></b:definitions>`;
  const result = await beautify(xml, { direction: 'TB', largeDiagram: 'fail' });
  const doc = parse(result.xml); const
    shapes = geometry(doc);
  const center = (id) => shapes.get(id).x + shapes.get(id).width / 2;
  assert.equal(semantics(doc), semantics(parse(xml)));
  assert.deepEqual(result.report.after.issues, []);
  assert.equal(center('a1'), center('a2'));
  assert.equal(center('b1'), center('b2'));
});

test('vertical offset attachments are straight when clear and avoid intervening obstacles', () => {
  const source = {
    x: 100, y: 30, width: 100, height: 60,
  };
  const target = {
    x: 140, y: 240, width: 100, height: 60,
  };
  const bounds = {
    x: 0, y: 0, width: 500, height: 500,
  };
  const straight = route(source, target, [source, target], bounds, { direction: 'TB' });
  assert.equal(straight.length, 2);
  assert.equal(straight[0].x, straight[1].x);
  assert.equal(straight[0].y, source.y + source.height);
  assert.equal(straight[1].y, target.y);
  const obstacle = {
    x: 120, y: 125, width: 110, height: 70,
  };
  const detour = route(source, target, [source, target, obstacle], bounds, { direction: 'TB' });
  assert.ok(detour.length > 2);
  for (let i = 1; i < detour.length; i += 1) {
    assert.equal(hits(detour[i - 1], detour[i], obstacle), false);
  }
});
