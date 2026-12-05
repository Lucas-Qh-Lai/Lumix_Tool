package tools.lumix.mobile;

import org.junit.Test;
import java.util.ArrayList;
import java.util.List;
import static org.junit.Assert.*;

public class HomeCameraMotionTest {
    private static final class Source implements HomeCameraMotion.Source {
        int starts;
        int stops;
        boolean available = true;
        HomeCameraMotion.Listener listener;
        public boolean start(HomeCameraMotion.Listener l) {
            starts++;
            listener = l;
            return available;
        }
        public void stop() { stops++; }
        void emit(long time, float... vector) { listener.onSample(time, vector); }
    }

    private final Source source = new Source();
    private final List<Long> sessions = new ArrayList<>();
    private final List<float[]> poses = new ArrayList<>();
    private final HomeCameraMotion.Output sink = (id, x, y, z, w) -> {
        sessions.add(id);
        poses.add(new float[]{x, y, z, w});
    };
    private final HomeCameraMotion motion = new HomeCameraMotion(source, sink);

    private void start() {
        motion.setForeground(true);
        motion.setRequested(true);
    }

    @Test public void subscribesOnlyWhileRequestedInForeground() {
        motion.setForeground(true);
        assertEquals(0, source.starts);
        motion.setForeground(false);
        motion.setRequested(true);
        assertEquals(0, source.starts);
        start();
        start();
        assertEquals(1, source.starts);
        source.emit(0, 0, 0, 0);
        HomeCameraMotion.Listener stale = source.listener;
        motion.setForeground(false);
        motion.setForeground(false);
        assertEquals(1, source.stops);
        stale.onSample(100, new float[]{0, 0, 0});
        assertEquals(1, poses.size());
        motion.setForeground(true);
        assertEquals(2, source.starts);
        stale.onSample(150, new float[]{0, 0, 0});
        source.emit(151, 0, 0, 0);
        assertEquals(2, poses.size());
        assertNotEquals(sessions.get(0), sessions.get(1));
        motion.setRequested(false);
        motion.setForeground(false);
        motion.setForeground(true);
        assertEquals(2, source.stops);
        assertEquals(2, source.starts);
        assertFalse(motion.isActive());
    }

    @Test public void limitsRapidReadingsAndStartsImmediatelyOnReturn() {
        start();
        for (int ms = 0; ms < 1000; ms++) source.emit(ms, 0, 0, 0);
        assertEquals(20, poses.size());
        motion.setRequested(false);
        motion.setRequested(true);
        source.emit(999, 0, 0, 0);
        assertEquals(21, poses.size());
    }

    @Test public void normalizesAndroidVectorsAndDropsMalformedReadings() {
        start();
        source.emit(0, (float[]) null);
        source.emit(0, 1, 2);
        source.emit(0, 0, 0, 0, 0);
        source.emit(0, 0, Float.NaN, 0, 1);
        source.emit(0, 0, 0, 0, Float.POSITIVE_INFINITY);
        assertTrue(poses.isEmpty());
        source.emit(0, 0, 0, .6f);
        source.emit(50, 0, 3, 0, -4);
        source.emit(100, 0, 0, 0, 1, Float.NaN);
        assertArrayEquals(new float[]{0, 0, .6f, .8f}, poses.get(0), .0001f);
        assertArrayEquals(new float[]{0, .6f, 0, -.8f}, poses.get(1), .0001f);
        assertArrayEquals(new float[]{0, 0, 0, 1}, poses.get(2), .0001f);
    }

    @Test public void staysInactiveWhenUnavailableOrRegistrationFails() {
        HomeCameraMotion absent = new HomeCameraMotion(null, sink);
        assertFalse(absent.supported());
        absent.setForeground(true);
        absent.setRequested(true);
        assertFalse(absent.isActive());
        source.available = false;
        start();
        assertFalse(motion.isActive());
        source.emit(1, 0, 0, 0);
        assertTrue(poses.isEmpty());
        motion.setForeground(false);
        source.available = true;
        motion.setForeground(true);
        source.emit(2, 0, 0, 0);
        assertEquals(1, poses.size());
    }
}
