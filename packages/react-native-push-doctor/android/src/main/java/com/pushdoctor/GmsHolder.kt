package com.pushdoctor

import android.content.Context
import com.google.android.gms.common.GoogleApiAvailability

/**
 * play-services-base is compileOnly. Touched only after [present].
 * https://developers.google.com/android/reference/com/google/android/gms/common/GoogleApiAvailability
 */
internal object GmsHolder {
  fun present(): Boolean = try {
    Class.forName("com.google.android.gms.common.GoogleApiAvailability")
    true
  } catch (_: Throwable) {
    false
  }

  /** ConnectionResult code (0 = SUCCESS). */
  fun availability(ctx: Context): Int =
    GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx)
}
