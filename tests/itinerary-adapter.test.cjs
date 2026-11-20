const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/api/itinerary-api.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const moduleScope = { exports: {} };
vm.runInNewContext(compiled.outputText, { exports: moduleScope.exports });
const { toItinerary } = moduleScope.exports;

test('proposal stays separate from a persisted plan and uses Korean time', () => {
  const proposal = {
    title: '동해 출사', feasible: true,
    conditions: { startsAt: '2026-11-22T01:00:00Z', endsAt: '2026-11-22T08:00:00Z' },
    days: [{ stops: [{ placeId: 'station', name: '동해역', photoId: 'photo-1', arrivalAt: '2026-11-22T01:15:00Z', departureAt: '2026-11-22T02:00:00Z' }],
      legs: [{ originId: 'station', destinationId: 'beach', mode: 'public_transit', durationSeconds: 1800, distanceMeters: 5000 }] }],
  };
  const result = toItinerary(proposal, undefined, []);
  assert.equal(result.id, 'proposal');
  assert.match(result.timeRange, /10:00/);
  assert.equal(result.legs[0].mode, 'transit');
  assert.equal(result.legs[0].fromPlaceId, 'station');
  assert.equal(result.legs[0].durationMinutes, 30);
  assert.equal(result.photoIds[0], 'photo-1');
});

test('saved plans retain their ID and multi-day duration without fabricated legs', () => {
  const result = toItinerary(undefined, { id: 'saved-1', title: '여행', startsAt: null, conditions: {}, stops: [
    { placeId: 'station', arrivalAt: '2026-11-22T01:00:00Z', departureAt: '2026-11-22T02:00:00Z' },
    { placeId: 'station', arrivalAt: '2026-11-23T01:00:00Z', departureAt: '2026-11-23T02:00:00Z' },
  ] }, [{ placeId: 'station', location: '동해역' }]);
  assert.equal(result.id, 'saved-1');
  assert.equal(result.dayCount, 2);
  assert.equal(result.timeline[0].description, '동해역');
  assert.equal(result.legs.length, 0);
  assert.equal(toItinerary(undefined, undefined, []), null);
});
