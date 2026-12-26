package pl.recreatio.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Random;

/** Viele SMS über eine Zeit verteilt ({@link BatchPlan}). */
public class BatchPlanTest {

    @Test
    public void spreadsOverTheWindow() {
        long hour = 3_600_000L;
        for (int seed = 0; seed < 50; seed++) {
            long[] at = BatchPlan.times(80, 1_000, hour, new Random(seed));
            assertEquals(80, at.length);
            assertEquals(1_000, at[0]);
            for (int i = 1; i < at.length; i++) {
                assertTrue(at[i] >= at[i - 1]);
                assertTrue(at[i] - at[i - 1] <= 2 * hour / 80 + 1);
            }
            assertTrue(at[79] <= 1_000 + hour);
            assertTrue(at[79] >= 1_000 + hour * 79 / 80 - 1);
        }
    }

    @Test
    public void nothingAndNoWindow() {
        assertEquals(0, BatchPlan.times(0, 5, 1000, new Random(1)).length);
        for (long at : BatchPlan.times(5, 5, 0, new Random(1))) assertEquals(5, at);
    }

    @Test
    public void staysUnderAndroidsLimit() {
        for (int parts = 1; parts < 10; parts++) assertTrue(60_000.0 / BatchPlan.gap(parts) * parts < 30);
    }

    @Test
    public void noSignalNeverUsesUpATry() {
        assertEquals(BatchPlan.WAIT, BatchPlan.after(4, 99));
        assertEquals(BatchPlan.WAIT, BatchPlan.after(2, 1));
        assertEquals(BatchPlan.RETRY, BatchPlan.after(1, 1));
        assertEquals(BatchPlan.GIVE_UP, BatchPlan.after(1, BatchPlan.TRIES));
        assertEquals(BatchPlan.GIVE_UP, BatchPlan.after(11, 1));
    }
}
