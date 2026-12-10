package android.provider;

/** Stand-in for android.provider.Settings: the phone's system settings. */
public final class Settings {
    private Settings() {}

    public static final class System {
        private System() {}
        /** What this simulated phone holds (null = no such setting). */
        public static String value;
        /** When set, the read throws it (a locked-down phone). */
        public static RuntimeException failure;
        /** The last name asked for. */
        public static String asked;

        public static String getString(android.content.ContentResolver resolver, String name) {
            asked = name;
            if (resolver == null) throw new NullPointerException("resolver");
            if (failure != null) throw failure;
            return value;
        }
    }
}
