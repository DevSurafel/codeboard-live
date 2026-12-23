const test = require('node:test');
const assert = require('node:assert/strict');
const { io: connect } = require('socket.io-client');
const { createServer } = require('../server');
const ACTIONS = require('../src/Action');

const once = (socket, event) => new Promise((resolve) => socket.once(event, resolve));
const join = (socket, roomId, username) =>
  new Promise((resolve) => socket.emit(ACTIONS.JOIN, { roomId, username }, resolve));

test('realtime room: join, sync, lock and run endpoint', async (t) => {
  const runner = async ({ language, code }) => ({ status: 'Accepted', stdout: `${language}:${code}` });
  const { server, io } = createServer({ runner });
  await new Promise((resolve) => server.listen(0, resolve));
  const url = `http://localhost:${server.address().port}`;
  const a = connect(url, { transports: ['websocket'] });
  const b = connect(url, { transports: ['websocket'] });
  t.after(() => {
    a.close();
    b.close();
    io.close();
    server.close();
  });

  const bad = await join(a, '', 'Ana');
  assert.ok(bad.error);

  const resA = await join(a, 'room1', 'Ana');
  assert.equal(resA.clients[0].isHost, true);

  // Host types before the second user joins: the newcomer gets the code.
  a.emit(ACTIONS.CODE_CHANGE, { code: 'int main(){}' });
  await new Promise((r) => setTimeout(r, 50));
  const resB = await join(b, 'room1', 'Ben');
  assert.equal(resB.roomState.code, 'int main(){}');
  assert.equal(resB.clients.length, 2);

  // Edits from B reach A.
  const synced = once(a, ACTIONS.SYNC_CODE);
  b.emit(ACTIONS.CODE_CHANGE, { code: 'edited by Ben' });
  assert.deepEqual(await synced, { code: 'edited by Ben' });

  // Host locks; B's edit is rejected and B is resynced to the room copy.
  const lockedEvt = once(b, ACTIONS.LOCK_ACCESS);
  a.emit(ACTIONS.LOCK_ACCESS, { locked: true });
  assert.deepEqual(await lockedEvt, { locked: true });
  const resync = once(b, ACTIONS.SYNC_CODE);
  b.emit(ACTIONS.CODE_CHANGE, { code: 'should be rejected' });
  assert.deepEqual(await resync, { code: 'edited by Ben' });

  // Doubts are attributed to the server-side username.
  const doubtEvt = once(a, ACTIONS.DOUBT);
  b.emit(ACTIONS.DOUBT, { doubt: 'What does line 1 do?' });
  assert.deepEqual((await doubtEvt).doubts, { Ben: 'What does line 1 do?' });

  // Host leaves: Ben becomes host and the lock is released.
  const left = once(b, ACTIONS.DISCONNECTED);
  a.emit(ACTIONS.LEAVE);
  const info = await left;
  assert.equal(info.hostId, b.id);
  assert.equal(info.locked, false);

  const res = await fetch(`${url}/api/run`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ language: 'c', code: 'x' }),
  });
  assert.deepEqual(await res.json(), { status: 'Accepted', stdout: 'c:x' });
  const empty = await fetch(`${url}/api/run`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ language: 'c', code: '  ' }),
  });
  assert.equal(empty.status, 400);
  const health = await (await fetch(`${url}/health`)).json();
  assert.equal(health.status, 'healthy');
});
