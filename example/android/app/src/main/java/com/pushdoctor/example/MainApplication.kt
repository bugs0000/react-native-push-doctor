package com.pushdoctor.example

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    createExampleChannels()
    loadReactNative(this)
  }

  /**
   * The channels the example audits (example/src/config.ts DEFAULT_CHANNELS).
   * createNotificationChannel() never lowers or raises the importance of an
   * existing channel, so a channel the user (or a device test) blocked stays
   * blocked across launches:
   * https://developer.android.com/reference/android/app/NotificationManager#createNotificationChannel(android.app.NotificationChannel)
   */
  private fun createExampleChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(NotificationManager::class.java) ?: return
    nm.createNotificationChannels(
      listOf(
        NotificationChannel("messages", "Messages", NotificationManager.IMPORTANCE_HIGH),
        NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_DEFAULT),
        NotificationChannel("quiet", "Quiet", NotificationManager.IMPORTANCE_LOW),
      )
    )
  }
}
