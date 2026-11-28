import assert from 'node:assert/strict';
import test from 'node:test';
import {matchLabel, nearestContainerPort} from '../public/shortlist-summary.js';
import {readMatchResponse} from '../public/report-progress.js';

test('fit labels distinguish a documented capability from a process-only lead', () => {
  assert.equal(matchLabel({percent:8, supported:1}, 'candidate'), 'Possible match');
  assert.equal(matchLabel({percent:17, supported:2}, 'candidate'), 'Good match');
  assert.equal(matchLabel({percent:75, supported:3}, 'candidate'), 'Great match');
  assert.equal(matchLabel({percent:100, supported:3}, 'enquiry'), 'Possible match');
  assert.equal(matchLabel({percent:90, outside:1}, 'candidate'), 'Possible match');
  assert.equal(nearestContainerPort(null), null);
  assert.equal(nearestContainerPort('Chonburi').name, 'Laem Chabang Port');
  assert.equal(nearestContainerPort('Samut Prakan').name, 'Bangkok Port');
});

test('progress accepts split messages, preserves backend errors and supports the original JSON API', async () => {
  const stages = [];
  const stream = chunks => new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    }
  }), {headers:{'Content-Type':'application/x-ndjson'}});
  const project = {projectId:'demo'};
  const result = await readMatchResponse(stream(['{"sta','ge":3}\n{"stage":4}\n','{"project":{"projectId":"demo"}}\n']), n => stages.push(n));
  assert.deepEqual(result, project);
  assert.deepEqual(stages, [3, 4]);
  assert.deepEqual(await readMatchResponse(Response.json(project), () => {}), project);
  await assert.rejects(readMatchResponse(stream(['{"error":"Try again"}\n']), () => {}), /Try again/);
  await assert.rejects(readMatchResponse(stream([]), () => {}), /connection closed/);
});
