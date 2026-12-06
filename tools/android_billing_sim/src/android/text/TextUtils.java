package android.text;

/** Used inside the Play Billing library's ProductDetails parser. */
public class TextUtils {
    public static boolean isEmpty(CharSequence s) { return s == null || s.length() == 0; }
}
