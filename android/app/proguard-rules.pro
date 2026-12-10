# YardScout keep rules for R8 (2026-12-10; R8 turned on in build.gradle for
# Google Play's 2027-02-15 DEX rule).
#
# Already kept by the libraries' own rules, so nothing is repeated here:
#   - every Capacitor plugin class with all its members, by name
#     (@capacitor/android ships "-keep public class * extends
#     com.getcapacitor.Plugin { *; }"): our PurchasesPlugin, ReviewPlugin and
#     AppEnvPlugin, and the npm plugins Capacitor loads by class name from
#     assets/capacitor.plugins.json;
#   - the web view bridge's @JavascriptInterface methods (Android's default
#     proguard-android-optimize.txt);
#   - Play Billing, Play Review and Firebase Messaging (their own AAR rules).

# Our own package is a few classes; keep it whole so the purchase and review
# code reads the same in a crash trace as in the source, and no future change
# to a library's rules can rename what the web shell calls.
-keep class com.benvuolo.yardscout.** { *; }

# Readable crash traces: keep line numbers; the bundle carries the mapping
# that turns renamed library frames back into names in Play Console.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
