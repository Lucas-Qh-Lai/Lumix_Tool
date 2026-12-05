const test = require('node:test');
const assert = require('node:assert/strict');

const motion = import('../src/components/cameraMotion.mjs');
const neutral = { pitch: 0, yaw: 0 };
const pose = (beta = 0, gamma = 0, alpha = 0) => ({ beta, gamma, alpha });
const nativeEvent = 'lumix-camera-motion';
const yaw = '--camera-motion-yaw';
const pitch = '--camera-motion-pitch';

test('home camera calibrates against the current grip, including an upright phone', async () => {
  const { createTiltTracker, webPose } = await motion;
  const track = createTiltTracker();
  const upright = webPose(pose(90, 0, 175));
  assert.deepEqual(track(upright), neutral);
  assert.deepEqual(track(webPose(pose(90.25, 0, 175.25))), neutral);
  // With the device upright, a change in heading turns it about its local y axis.
  const rotated = track(webPose(pose(90, 0, 195)));
  assert.ok(rotated.yaw > 0.6 && rotated.yaw <= 1);
  assert.equal(rotated.pitch, 0);
  assert.deepEqual(track({ x: -upright.x, y: -upright.y, z: -upright.z, w: -upright.w }), neutral);
  assert.deepEqual(track(upright), neutral);
  const wrap = createTiltTracker();
  wrap(webPose(pose(90, 0, 359.8)));
  assert.deepEqual(wrap(webPose(pose(90, 0, 0.1))), neutral);
});

test('home camera rejects bad samples, bounds the effect and recalibrates on resume and rotation', async () => {
  const { createTiltTracker, webPose } = await motion;
  const track = createTiltTracker();
  assert.equal(webPose(pose(null)), null);
  for (const sample of [null, {}, { x: NaN, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 0, w: 0 }]) {
    assert.equal(track(sample), null);
  }
  track(webPose(pose()));
  assert.deepEqual(track(webPose(pose(0, 0, 70))), neutral);
  const tilt = track(webPose(pose(0, 20)));
  assert.ok(tilt.yaw > 0);
  for (const [rotation, expected] of [
    [90, { pitch: tilt.yaw, yaw: 0 }],
    [180, { pitch: 0, yaw: -tilt.yaw }],
    [-90, { pitch: -tilt.yaw, yaw: 0 }],
  ]) {
    assert.deepEqual(track(webPose(pose(), rotation)), neutral);
    assert.deepEqual(track(webPose(pose(0, 20), rotation)), expected);
  }
  assert.deepEqual(track({ ...webPose(pose(-65, 30)), session: 2 }), neutral);
  assert.equal(track({ ...webPose(pose()), session: 1 }), null);
  for (let beta = -180; beta <= 180; beta += 15) {
    for (let gamma = -90; gamma <= 90; gamma += 15) {
      const { pitch, yaw } = track({ ...webPose(pose(beta, gamma)), session: 2 });
      assert.ok(Math.abs(pitch) <= 1 && Math.abs(yaw) <= 1);
    }
  }
});

function fixture({ native = false, observer = false, reduce = false } = {}) {
  const props = new Map([['--camera-yaw', '4deg']]);
  const calls = [];
  const frames = new Map();
  let lastId = 0, intersection;
  const card = { style: {
    setProperty(k, v) { props.set(k, v); },
    removeProperty(k) { props.delete(k); },
  } };
  const doc = new EventTarget();
  const pref = Object.assign(new EventTarget(), { matches: reduce });
  const win = Object.assign(new EventTarget(), {
    document: doc,
    matchMedia: () => pref,
    LumixAndroid: native && { setCameraMotionEnabled(enabled) { calls.push(enabled); return true; } },
    requestAnimationFrame(cb) { frames.set(++lastId, cb); return lastId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    IntersectionObserver: observer && class {
      constructor(cb) { intersection = cb; }
      observe(node) { assert.equal(node, card); }
      disconnect() { intersection = null; }
    } || undefined,
  });
  const send = (type, payload = {}) => win.dispatchEvent(Object.assign(new Event(type), payload));
  return {
    props, calls, card, win, frames, send,
    visible: visible => { doc.hidden = !visible; doc.dispatchEvent(new Event('visibilitychange')); },
    reduced: value => { pref.matches = value; pref.dispatchEvent(new Event('change')); },
    inView: value => intersection?.([{ isIntersecting: value }]),
    flush(time) { const pending = Array.from(frames.values()); frames.clear(); for (const cb of pending) cb(time); },
    sensor: detail => send(nativeEvent, { detail }),
    web: (...args) => send('deviceorientation', pose(...args)),
  };
}

test('native motion runs only while a home card is visible with animation enabled', async () => {
  const { observeCameraMotion, webPose } = await motion;
  const f = fixture({ native: true, observer: true, reduce: true });
  const dispose = observeCameraMotion(f.card, f.win);
  f.inView(true);
  assert.deepEqual(f.calls, []);
  f.reduced(false);
  assert.deepEqual(f.calls, [true]);
  f.web(); f.web(15);
  assert.equal(f.frames.size, 0, 'native and web samples are never mixed');
  f.sensor(webPose(pose()));
  f.sensor(webPose(pose(-15)));
  f.flush(5);
  assert.ok(Number(f.props.get(pitch)) > 0);
  f.sensor({ reset: true });
  assert.equal(f.props.has(pitch), false);
  f.sensor(webPose(pose(60))); f.sensor(webPose(pose(40)));
  f.visible(false);
  assert.equal(f.frames.size, 0);
  f.inView(false); f.visible(true);
  assert.deepEqual(f.calls, [true, false]);
  f.inView(true);
  f.sensor(webPose(pose(-20)));
  assert.equal(f.frames.size, 0, 'the first sample after resuming sets the new center');
  f.reduced(true); f.reduced(false);
  f.send('pagehide'); f.send('pageshow');
  dispose();
  f.reduced(false); f.inView(true); f.send('pageshow');
  f.sensor(webPose(pose(30))); f.sensor(webPose(pose()));
  assert.equal(f.frames.size, 0);
  assert.equal(f.props.get('--camera-yaw'), '4deg');
  assert.deepEqual(f.calls, [true, false, true, false, true, false, true, false]);
});

test('web motion coalesces bursts and leaves pointer input intact after disposal', async () => {
  const { observeCameraMotion } = await motion;
  const f = fixture();
  const dispose = observeCameraMotion(f.card, f.win);
  f.web(null);
  f.web(0);
  assert.equal(f.frames.size, 0);
  for (let n = 1; n <= 20; n++) f.web(0, n);
  assert.equal(f.frames.size, 1);
  f.flush(50);
  const value = Number(f.props.get(yaw));
  assert.ok(value > 0);
  f.web(0, 20);
  assert.equal(f.frames.size, 0, 'steady grip schedules no extra rendering');
  f.web(0, -20);
  f.flush(60);
  assert.equal(Number(f.props.get(yaw)), value);
  f.flush(84);
  assert.equal(Number(f.props.get(yaw)), -value);
  f.web(0);
  dispose();
  f.web(0, 20);
  assert.equal(f.frames.size, 0);
  assert.deepEqual(Array.from(f.props), [['--camera-yaw', '4deg']]);
});

test('an unavailable native sensor leaves the pointer preview working', async () => {
  const { observeCameraMotion } = await motion;
  const f = fixture({ native: true });
  f.win.LumixAndroid.setCameraMotionEnabled = enabled => { f.calls.push(enabled); return false; };
  const dispose = observeCameraMotion(f.card, f.win);
  f.web(); f.web(15);
  assert.equal(f.frames.size, 0);
  dispose();
  assert.deepEqual(f.calls, [true, false]);
  assert.deepEqual(Array.from(f.props), [['--camera-yaw', '4deg']]);
});
