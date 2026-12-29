const test = require('node:test'), assert = require('node:assert'), C = require('./core.js');
const v = (id, duration, extra) => ({ id, duration, title: 'Ролик ' + id, published: '2022-05-01T00:00:00Z', views: 1, ...extra });
test('длительности', () => { assert.equal(C.seconds('PT1H2M3S'), 3723); assert.equal(C.seconds('P0D'), null); assert.equal(C.fmt(3723), '1:02:03'); });
test('ввод', () => {
  assert.equal(C.parseInput('@abc').type, 'handle');
  assert.equal(C.parseInput('https://youtu.be/xyz').value, 'xyz');
  assert.equal(C.parseInput('youtube.com/@abc/videos').value, '@abc');
  assert.equal(C.parseInput('Просто имя').type, 'name');
});
test('фильтры и дубли', () => {
  const all = [v('a', 600), v('a', 600), v('b', 60), v('c', 600, { published: '2020-01-01T00:00:00Z' })];
  assert.deepEqual(C.filter(all, { from: '2021-01-01', kind: 'long' }).map(x => x.id), ['a']);
  assert.equal(C.filter([], {}).length, 0);
});
test('подбор', () => {
  const sum = l => l.reduce((n, x) => n + (x.duration || 0), 0);
  assert.equal(sum(C.pick([v('a', 2000), v('b', 1600), v('c', 1500), v('d', 2100)], 3600)), 3600);
  assert.equal(sum(C.pick([v('a', 500)], 3600)), 500);
  assert.deepEqual(C.pick([v('u', null)], 3600), []);
  assert.equal(C.pick([v('a', 900), v('b', 900)], 900, [v('b', 900)])[0].id, 'b');
});
