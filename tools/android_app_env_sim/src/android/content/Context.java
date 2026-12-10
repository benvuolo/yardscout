package android.content;

/** Stand-in: a context that hands out the one content resolver. */
public class Context {
    public ContentResolver getContentResolver() { return new ContentResolver(); }
}
