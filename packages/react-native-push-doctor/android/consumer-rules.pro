# react-native-push-doctor: Firebase / Play services are OPTIONAL (compileOnly).
# The holder classes are only loaded after a Class.forName() check, so R8 must
# not fail when the consuming app does not ship them.
-dontwarn com.google.firebase.messaging.**
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.common.**
-dontwarn com.google.android.gms.tasks.**
-keep class com.pushdoctor.PushDoctorFcm { *; }
-keep class com.pushdoctor.PushDoctorFcmReceiver { *; }
-keep class com.pushdoctor.PushDoctorBootReceiver { *; }
