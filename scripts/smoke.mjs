#!/usr/bin/env node
// Live smoke test for the deployed Champul 2.0 Worker. No dependencies.
const BASE = (process.argv[2] || "https://champul2.champul.workers.dev").replace(/\/$/, "");
const WS_BASE = BASE.replace(/^http/, "ws");
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function randCode() { return Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(""); }

function open(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    const waiters = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      const waiter = waiters.shift();
      if (waiter) waiter.resolve(msg); else inbox.push(msg);
    });
    ws.addEventListener("open", () => resolve(client));
    ws.addEventListener("error", () => { /* close will follow */ });
    const client = {
      ws, url,
      next(timeout = 10000) {
        if (inbox.length) return Promise.resolve(inbox.shift());
        return new Promise((resolveMsg, rejectMsg) => {
          const timer = setTimeout(() => { rejectMsg(new Error(`timeout waiting for message from ${url}`)); }, timeout);
          waiters.push({ resolve: (m) => { clearTimeout(timer); resolveMsg(m); }, reject: rejectMsg });
        });
      },
      async expectType(type, timeout = 10000) {
        const msg = await this.next(timeout);
        if (msg.type !== type) throw new Error(`expected ${type} from ${url}, got ${JSON.stringify(msg)}`);
        return msg;
      },
      send(obj) { ws.send(JSON.stringify(obj)); },
      close() { try { ws.close(1000, "bye"); } catch (e) { console.error("close error", e); } },
      closed(timeout = 10000) {
        return new Promise((resolveClose, rejectClose) => {
          if (ws.readyState === WebSocket.CLOSED) return resolveClose({ code: 1006, reason: "" });
          const timer = setTimeout(() => rejectClose(new Error(`timeout waiting for close ${url}`)), timeout);
          ws.addEventListener("close", (ev) => { clearTimeout(timer); resolveClose({ code: ev.code, reason: ev.reason }); }, { once: true });
        });
      },
    };
    setTimeout(() => reject(new Error(`open timeout ${url}`)), 10000);
  });
}

async function openWithRetry(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i += 1) {
    try { return await open(url); } catch (err) { last = err; await sleep(1500 * (i + 1)); }
  }
  throw last;
}

function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function run() {
  const code = randCode();
  const fresh = randCode();
  console.log(`smoke: base=${BASE} code=${code}`);

  // security headers on the landing response
  {
    const res = await fetch(`${BASE}/`);
    assert(res.status === 200, `home status ${res.status}`);
    const csp =
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' wss: ; font-src 'self'; frame-ancestors 'none'; base-uri 'none'";
    assert(res.headers.get("content-security-policy") === csp, `csp: ${res.headers.get("content-security-policy")}`);
    assert(res.headers.get("x-content-type-options") === "nosniff", "nosniff header");
    assert(res.headers.get("referrer-policy") === "no-referrer", "referrer policy header");
    assert(
      res.headers.get("permissions-policy") === "camera=(), microphone=(), geolocation=()",
      "permissions policy header",
    );
    const health = await (await fetch(`${BASE}/api/health`)).json();
    assert(typeof health.version === "string" && health.version.length > 0, "health version");
    assert(typeof health.build === "string" && health.build.length > 0, "health build");
    console.log("headers ok");
  }

  // a) never-created room without create=1 -> ended + 4001
  {
    const ws = await openWithRetry(`${WS_BASE}/ws/${fresh}?name=A`);
    const msg = await ws.expectType("ended");
    assert(msg.reason.includes("ended") || msg.reason.includes("Create"), `ended reason: ${msg.reason}`);
    const closed = await ws.closed();
    assert(closed.code === 4001, `expected close 4001 got ${closed.code}`);
    console.log("a ok");
  }

  // b) create
  const a = await openWithRetry(`${WS_BASE}/ws/${code}?create=1&name=Ann&seat=0`);
  const aState = await a.expectType("state");
  assert(aState.state.phase === "lobby", "lobby phase");
  assert(aState.you.isHost === true, "A host");
  assert(aState.state.players.filter(Boolean).length === 1, "1 player");
  console.log("b ok");

  // c) create same code again -> error + 4002
  {
    const dup = await open(`${WS_BASE}/ws/${code}?create=1&name=Dup`);
    const err = await dup.expectType("error");
    assert(err.message.includes("taken"), `dup message: ${err.message}`);
    const closed = await dup.closed();
    assert(closed.code === 4002, `expected 4002 got ${closed.code}`);
    console.log("c ok");
  }

  // d) second player joins
  const b = await open(`${WS_BASE}/ws/${code}?name=Ben&seat=1`);
  const bState = await b.expectType("state");
  assert(bState.you.isHost === false, "B not host");
  const aSawB = await a.expectType("state");
  assert(aSawB.state.players.filter(Boolean).length === 2, "2 players");
  console.log("d ok");

  // e) spectators cap
  const s1 = await open(`${WS_BASE}/ws/${code}?name=S1&role=spectator`);
  await s1.expectType("state"); await a.expectType("state"); await b.expectType("state");
  const s2 = await open(`${WS_BASE}/ws/${code}?name=S2&role=spectator`);
  await s2.expectType("state"); await a.expectType("state"); await b.expectType("state"); await s1.expectType("state");
  const s3 = await open(`${WS_BASE}/ws/${code}?name=S3&role=spectator`);
  const full = await s3.expectType("error");
  assert(full.message === "The spectator area is full.", `spectator msg: ${full.message}`);
  const s3Closed = await s3.closed();
  assert(s3Closed.code === 4002, `spectator close ${s3Closed.code}`);
  s1.close();
  await a.expectType("state"); await b.expectType("state"); await s2.expectType("state"); // s1 leave
  s2.close();
  await a.expectType("state"); await b.expectType("state"); // s2 leave
  console.log("e ok");

  // f) start
  a.send({ type: "start" });
  const startedA = await a.expectType("state");
  const startedB = await b.expectType("state");
  assert(startedA.state.phase === "playing", "playing");
  assert(startedA.events && startedA.events.events.some((e) => e.type === "turn"), "turn event");
  assert(startedB.state.phase === "playing", "B playing");
  console.log("f ok");

  // g) roll by turn player, error for other
  const turn = startedA.state.turn;
  const turnSock = turn === aState.you.seat ? a : b;
  const otherSock = turn === aState.you.seat ? b : a;
  turnSock.send({ type: "roll" });
  const rolled = await turnSock.expectType("state");
  const rolledOther = await otherSock.expectType("state");
  assert(rolled.events && rolled.events.events.some((e) => e.type === "roll"), "roll event");
  assert(rolled.state.lastRoll || rolled.state.players.some((p) => p && p.rollBank.length > 0), "roll recorded");
  assert(rolledOther.state.lastRoll, "other saw roll");
  otherSock.send({ type: "roll" });
  const notTurn = await otherSock.expectType("error");
  assert(typeof notTurn.message === "string" && notTurn.message.length > 0, "error on wrong turn");
  console.log("g ok");

  // h) emoji
  a.send({ type: "emoji", id: 2 });
  const emojiB = await b.expectType("emoji");
  const emojiA = await a.expectType("emoji");
  assert(emojiB.seat === aState.you.seat && emojiB.id === 2, "emoji payload");
  assert(emojiA.seat === aState.you.seat && emojiA.id === 2, "emoji echoed to sender");
  a.send({ type: "emoji", id: 3 });
  let gotUnexpected = false;
  try {
    const maybe = await b.next(2500);
    if (maybe.type === "emoji") gotUnexpected = true;
  } catch { /* timeout is the expected path */ }
  assert(gotUnexpected === false, "throttled emoji should not be delivered");
  console.log("h ok");

  // i) ping produces no error
  b.send({ type: "ping" });
  let pingError = false;
  try {
    const maybe = await b.next(1500);
    if (maybe.type === "error") pingError = true;
  } catch { /* no message is fine */ }
  assert(!pingError, "ping produced error");
  console.log("i ok");

  // j) disconnect and reconnect
  b.close();
  const sawAway = await a.expectType("state");
  const bPlayer = sawAway.state.players.find((p) => p && p.seat === bState.you.seat);
  assert(bPlayer && bPlayer.away === true, "B away");
  const b2 = await open(`${WS_BASE}/ws/${code}?name=Ben&session=${encodeURIComponent(bState.you.session)}`);
  const b2State = await b2.expectType("state");
  assert(b2State.you.seat === bState.you.seat, "same seat");
  const aSawBack = await a.expectType("state");
  const bBack = aSawBack.state.players.find((p) => p && p.seat === bState.you.seat);
  assert(bBack && bBack.away === false, "B back");
  console.log("j ok");

  // k) lone creator: close socket, reconnect within grace with saved session.
  a.close(); b2.close();
  await sleep(500);
  const soloCode = randCode();
  const solo = await openWithRetry(`${WS_BASE}/ws/${soloCode}?create=1&name=Solo&seat=0`);
  const soloState = await solo.expectType("state");
  assert(soloState.you.seat === 0, "solo seat");
  const soloSession = soloState.you.session;
  solo.close();
  await sleep(2000);
  const soloBack = await openWithRetry(`${WS_BASE}/ws/${soloCode}?name=Solo&session=${encodeURIComponent(soloSession)}`);
  const soloBackState = await soloBack.expectType("state");
  assert(soloBackState.you.seat === 0, "solo kept seat");
  assert(soloBackState.state.phase === "lobby", "solo still lobby");
  soloBack.close();
  console.log("k ok");

  // l) rate limit: one socket floods 40 pings in a second, gets one warning, other player still works.
  {
    const rateCode = randCode();
    const fast = await openWithRetry(`${WS_BASE}/ws/${rateCode}?create=1&name=Fast&seat=0`);
    await fast.expectType("state");
    const calm = await open(`${WS_BASE}/ws/${rateCode}?name=Calm&seat=1`);
    await calm.expectType("state");
    await fast.expectType("state"); // calm joined

    for (let i = 0; i < 40; i += 1) fast.send({ type: "ping" });
    let warning = null;
    for (let i = 0; i < 10 && warning === null; i += 1) {
      const msg = await fast.next(5000);
      if (msg.type === "error") warning = msg;
    }
    assert(warning !== null, "flood produced no rate-limit error");
    assert(warning.message === "Slow down.", `rate-limit message: ${warning.message}`);

    calm.send({ type: "emoji", id: 2 });
    const emoji = await calm.expectType("emoji");
    assert(emoji.seat === 1 && emoji.id === 2, `calm emoji: ${JSON.stringify(emoji)}`);
    fast.close();
    calm.close();
    console.log("l ok");
  }

  console.log("SMOKE OK");
}

const timeout = setTimeout(() => { console.error("SMOKE TIMEOUT"); process.exit(1); }, 45000);
run().then(() => { clearTimeout(timeout); process.exit(0); }).catch((err) => {
  clearTimeout(timeout);
  console.error("SMOKE FAIL:", err && err.stack ? err.stack : err);
  process.exit(1);
});
