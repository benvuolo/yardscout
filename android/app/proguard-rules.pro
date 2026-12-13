# YardScout keep rules for R8 (2026-12-10; R8 turned on in build.gradle for
# Google Play's 2027-02-15 DEX rule).
#
# Already kept by the libraries' own rules, so nothing is repeated here
# (except Capacitor's core, below: its rules turned out not to be enough):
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

# Capacitor's core, whole (2026-12-13). The bridge works by reflection
# throughout: it reads @CapacitorPlugin (with each plugin's permission list),
# @PluginMethod, @PermissionCallback and @ActivityCallback at runtime, finds
# plugin methods by name, and exposes its message handler to the WebView.
# Capacitor's own rules keep the plugin classes but not the annotation types,
# and Android makes annotation objects at runtime, so R8 saw nothing that
# implements @CapacitorPlugin, decided the plugin's stored annotation was
# always null, and deleted the permission code. In 1.13.7 build 50 (internal
# track only) checkPermissions answered nothing for PushNotifications and
# Geolocation, requestPermissions fell into the legacy path and
# requestAllPermissions never answered: alerts and "Near me" could not ask
# for permission. Found by tools/android_smoke.mjs on an emulator; the shrunk
# DEX showed Plugin.getPermissionStates() reduced to "missing @CapacitorPlugin
# annotation" + an empty map. Keeping the package (a few hundred KB of the
# app's DEX) stops R8 reasoning about it at all. ("class" here also matches
# interfaces and annotation types, com.getcapacitor.annotation.* included.)
-keep class com.getcapacitor.** { *; }
-keepattributes RuntimeVisibleAnnotations,AnnotationDefault

# Readable crash traces: keep line numbers; the bundle carries the mapping
# that turns renamed library frames back into names in Play Console.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
