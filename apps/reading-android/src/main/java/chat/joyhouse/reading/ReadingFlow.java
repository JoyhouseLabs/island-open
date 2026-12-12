package chat.joyhouse.reading;

/** Navigation shared by the native audio and local document handoffs. */
final class ReadingFlow {
    private ReadingFlow() {}

    static boolean isReader(String origin, String url) {
        return origin != null && (origin + "/read-along").equals(url);
    }

    static String responseHint(int status) {
        switch (status) {
            case 401: return "登录已过期，请回到书页重新登录。";
            case 409: return "对话请求已过期、段落已改变或已达上限，请回到书页查看。";
            case 503: return "语音暂未开放，请先用文字记录感想。";
            case 502: return "语音服务未接通，请稍后重试。";
            default: return "服务暂时不可用，请回到书页重试。";
        }
    }
}
