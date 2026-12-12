package chat.joyhouse.reading;

import org.junit.Test;
import static org.junit.Assert.*;

public class ReadingFlowTest {
    @Test public void onlyTheConfiguredReadingPageCanOpenNativeTools() {
        String origin = "https://example.org";
        assertTrue(ReadingFlow.isReader(origin, origin + "/read-along"));
        assertFalse(ReadingFlow.isReader(origin, origin + "/read-along-more"));
        assertFalse(ReadingFlow.isReader(origin, "https://other.example/read-along"));
        assertFalse(ReadingFlow.isReader(origin, null));
    }
    @Test public void callErrorsGiveReadersARecoveryAction() {
        assertTrue(ReadingFlow.responseHint(401).contains("重新登录"));
        assertTrue(ReadingFlow.responseHint(409).contains("书页"));
        assertTrue(ReadingFlow.responseHint(503).contains("文字"));
        assertTrue(ReadingFlow.responseHint(502).contains("稍后重试"));
        assertTrue(ReadingFlow.responseHint(500).contains("书页"));
    }
}
