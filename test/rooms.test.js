const test = require('node:test');
const assert = require('node:assert/strict');
const { RoomStore, validateJoin, LIMITS } = require('../server/rooms');

test('validateJoin trims input and rejects bad values', () => {
  assert.deepEqual(validateJoin({ roomId: ' r1 ', username: ' ana ' }), { roomId: 'r1', username: 'ana' });
  assert.ok(validateJoin({ roomId: '', username: 'ana' }).error);
  assert.ok(validateJoin({ roomId: 'r1', username: 'x'.repeat(LIMITS.username + 1) }).error);
  assert.ok(validateJoin().error);
});

test('first member is host and host passes to the next member', () => {
  const store = new RoomStore();
  store.addMember('r', 'a', 'Ana');
  store.addMember('r', 'b', 'Ben');
  assert.equal(store.get('r').hostId, 'a');
  store.setLocked('r', 'a', true);
  const room = store.removeMember('r', 'a');
  assert.equal(room.hostId, 'b');
  assert.equal(room.locked, false);
  assert.equal(store.removeMember('r', 'b'), null);
  assert.equal(store.get('r'), undefined, 'empty rooms are deleted');
});

test('lock blocks edits from non-hosts only', () => {
  const store = new RoomStore();
  store.addMember('r', 'a', 'Ana');
  store.addMember('r', 'b', 'Ben');
  assert.equal(store.setLocked('r', 'b', true), false, 'only the host can lock');
  assert.equal(store.setLocked('r', 'a', true), true);
  assert.equal(store.setCode('r', 'b', 'x'), false);
  assert.equal(store.setCode('r', 'a', 'host code'), true);
  assert.equal(store.snapshot('r').code, 'host code');
});

test('rejects oversized code, unknown languages and empty doubts', () => {
  const store = new RoomStore();
  store.addMember('r', 'a', 'Ana');
  assert.equal(store.setCode('r', 'a', 'x'.repeat(LIMITS.code + 1)), false);
  assert.equal(store.setLanguage('r', 'a', 'cobol'), false);
  assert.equal(store.setLanguage('r', 'a', 'python'), true);
  assert.equal(store.addDoubt('r', 'a', '   '), null);
  assert.equal(store.addDoubt('r', 'a', 'why line 3?'), 'Ana');
  assert.deepEqual(store.snapshot('r').doubts, { Ana: 'why line 3?' });
});
