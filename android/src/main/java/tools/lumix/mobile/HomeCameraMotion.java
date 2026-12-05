package tools.lumix.mobile;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

/** A main-thread subscription for the home preview. No samples are buffered. */
final class HomeCameraMotion {
    static final int INTERVAL_US = 50_000;

    interface Listener { void onSample(long nowMs, float[] vector); }
    interface Source {
        boolean start(Listener listener);
        void stop();
    }
    interface Output { void onPose(long session, float x, float y, float z, float w); }

    private final Source source;
    private final Output output;
    private boolean requested;
    private boolean foreground;
    private boolean active;
    private long session;
    private long nextMs;

    HomeCameraMotion(Source source, Output output) {
        this.source = source;
        this.output = output;
    }

    boolean supported() { return source != null; }
    boolean isActive() { return active; }

    void setRequested(boolean value) {
        requested = value;
        update();
    }

    void setForeground(boolean value) {
        foreground = value;
        update();
    }

    private void update() {
        boolean enable = requested && foreground && supported();
        if (enable == active) return;
        if (enable) {
            long id = ++session;
            nextMs = 0;
            active = source.start((time, vector) -> sample(id, time, vector));
        } else {
            active = false;
            source.stop();
        }
    }

    private void sample(long id, long nowMs, float[] vector) {
        if (!active || id != session || nowMs < nextMs || vector == null || vector.length < 3) return;
        float x = vector[0], y = vector[1], z = vector[2];
        float norm = x*x + y*y + z*z;
        // Android's fourth component is optional. Any fifth component is heading accuracy.
        float w = vector.length >= 4 ? vector[3] : (float) Math.sqrt(Math.max(0f, 1f - norm));
        norm += w*w;
        if (!Float.isFinite(norm) || norm <= 0f) return;
        float scale = (float) (1d / Math.sqrt(norm));
        nextMs = nowMs + INTERVAL_US / 1000L;
        output.onPose(id, x*scale, y*scale, z*scale, w*scale);
    }

    static Source sensors(Context context) {
        try {
            SensorManager manager = context.getSystemService(SensorManager.class);
            if (manager == null) return null;
            Sensor game = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
            Sensor ordinary = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (game == null && ordinary == null) return null;
            return new Source() {
                private SensorEventListener registered;

                @Override public boolean start(Listener listener) {
                    for (Sensor sensor : new Sensor[]{game, ordinary}) {
                        if (sensor == null) continue;
                        registered = new SensorEventListener() {
                            @Override public void onSensorChanged(SensorEvent event) {
                                if (registered == this) listener.onSample(SystemClock.uptimeMillis(), event.values);
                            }
                            @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
                        };
                        try {
                            if (manager.registerListener(registered, sensor, INTERVAL_US)) return true;
                        } catch (RuntimeException ignored) {}
                        stop();
                    }
                    return false;
                }

                @Override public void stop() {
                    SensorEventListener old = registered;
                    registered = null;
                    if (old != null) {
                        try { manager.unregisterListener(old); } catch (RuntimeException ignored) {}
                    }
                }
            };
        } catch (RuntimeException ignored) {
            return null;
        }
    }
}
