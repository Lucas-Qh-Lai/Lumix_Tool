const NATIVE_EVENT = 'lumix-camera-motion';
const PITCH = '--camera-motion-pitch';
const YAW = '--camera-motion-yaw';
const RAD = Math.PI / 180;

function multiply(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

// W3C Device Orientation specifies intrinsic Z, X, Y rotations in degrees.
export function webPose({ alpha, beta, gamma }, rotation = 0) {
  if (![alpha ?? 0, beta, gamma].every(Number.isFinite)) return null;
  const axis = (name, value) => ({
    x: 0, y: 0, z: 0, w: Math.cos(value * RAD / 2), [name]: Math.sin(value * RAD / 2),
  });
  return { ...multiply(multiply(axis('z', alpha ?? 0), axis('x', beta)), axis('y', gamma)), rotation };
}

// Ignore hand tremor near neutral and ease toward the CSS travel limits.
function response(value) {
  const tilt = Math.max(0, Math.abs(value) - Math.sin(0.6 * RAD));
  return Math.round(100 * Math.sign(value) * Math.tanh(tilt * 3.8)) / 100 || 0;
}

export function createTiltTracker() {
  let reference, lastRotation, lastSession;
  return pose => {
    if (!pose) return null;
    const { x, y, z, w, rotation = 0, session = 0 } = pose;
    if (![x, y, z, w, rotation, session].every(Number.isFinite) || session < lastSession) return null;
    const length = Math.hypot(x, y, z, w);
    if (!Number.isFinite(length) || length < 1e-6) return null;
    const q = { x: x / length, y: y / length, z: z / length, w: w / length };
    const angle = (rotation % 360 + 360) % 360;
    if (!reference || angle !== lastRotation || session !== lastSession) {
      reference = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
      lastRotation = angle;
      lastSession = session;
      return { pitch: 0, yaw: 0 };
    }
    // Project the screen normal into the initial grip's frame. This remains
    // continuous when held upright or when the quaternion changes sign.
    const r = multiply(reference, q);
    const nx = 2 * (r.x * r.z + r.w * r.y);
    const ny = 2 * (r.y * r.z - r.w * r.x);
    const cos = Math.cos(angle * RAD);
    const sin = Math.sin(angle * RAD);
    return { pitch: response(nx * sin + ny * cos), yaw: response(nx * cos - ny * sin) };
  };
}

// Called only while the home card is mounted. Never request a permission for
// this decoration. A native refusal may mean system animations are disabled.
export function observeCameraMotion(card, win = window) {
  const doc = win.document;
  const reduce = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const bridge = win.LumixAndroid;
  const native = typeof bridge?.setCameraMotionEnabled === 'function';
  const type = native ? NATIVE_EVENT : 'deviceorientation';
  let active = false, pageShown = true, disposed = false;
  let inView = !win.IntersectionObserver;
  let track, frame = null, next, previous, lastDraw;

  function reset() {
    if (frame != null) win.cancelAnimationFrame(frame);
    frame = null;
    track = createTiltTracker();
    lastDraw = -Infinity;
    next = null;
    previous = { pitch: 0, yaw: 0 };
    card.style.removeProperty(PITCH);
    card.style.removeProperty(YAW);
  }
  function draw(time) {
    frame = null;
    if (!active || !next) return;
    if (time - lastDraw < 32) {
      frame = win.requestAnimationFrame(draw);
      return;
    }
    card.style.setProperty(PITCH, String(next.pitch));
    card.style.setProperty(YAW, String(next.yaw));
    previous = next;
    next = null;
    lastDraw = time;
  }
  function sample(event) {
    if (!active) return;
    if (native && event.detail?.reset === true) { reset(); return; }
    const tilt = track(native ? event.detail : webPose(event, win.screen?.orientation?.angle ?? win.orientation ?? 0));
    if (!tilt) return;
    if (tilt.pitch === previous.pitch && tilt.yaw === previous.yaw) { next = null; return; }
    next = tilt;
    if (frame == null) frame = win.requestAnimationFrame(draw);
  }
  function sync() {
    const run = !disposed && pageShown && !doc.hidden && !reduce?.matches && inView;
    if (run === active) return;
    active = run;
    reset();
    if (run) win.addEventListener(type, sample);
    else win.removeEventListener(type, sample);
    if (native) {
      try {
        bridge.setCameraMotionEnabled(run);
      } catch {
        // A closed WebView cannot deliver poses. Pointer input is independent.
      }
    }
  }
  const hide = () => { pageShown = false; sync(); };
  const show = () => { pageShown = true; sync(); };
  const observer = win.IntersectionObserver && new win.IntersectionObserver(entries => {
    inView = entries[entries.length - 1]?.isIntersecting === true;
    sync();
  });
  observer?.observe(card);
  doc.addEventListener('visibilitychange', sync);
  win.addEventListener('pagehide', hide);
  win.addEventListener('pageshow', show);
  reduce?.addEventListener?.('change', sync);
  sync();
  return () => {
    disposed = true;
    observer?.disconnect();
    doc.removeEventListener('visibilitychange', sync);
    win.removeEventListener('pagehide', hide);
    win.removeEventListener('pageshow', show);
    reduce?.removeEventListener?.('change', sync);
    sync();
  };
}
