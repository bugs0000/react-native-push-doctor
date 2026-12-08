package com.pushdoctor.miui

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class PushDoctorMiuiPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == PushDoctorMiuiModule.NAME) PushDoctorMiuiModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      // Positional on purpose: RN 0.76 names these parameters _name, _className, ...
      // so named arguments only compile on newer React Native.
      PushDoctorMiuiModule.NAME to ReactModuleInfo(
        PushDoctorMiuiModule.NAME,
        PushDoctorMiuiModule.NAME,
        false, // canOverrideExistingModule
        false, // needsEagerInit
        false, // isCxxModule
        true, // isTurboModule
      )
    )
  }
}
