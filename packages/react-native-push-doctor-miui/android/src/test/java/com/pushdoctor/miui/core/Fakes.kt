package com.pushdoctor.miui.core

/** Stand-in for android.content.Context (only its Class object is used as the parameter type). */
class FakeContext

/** AppOpsManager double WITHOUT a MIUI OP_AUTO_START field -> probe must fall back to 10008. */
class FakeAppOps(private val answer: () -> Int) {
  var lastOp: Int? = null
  var calls = 0
  @Suppress("unused")
  fun checkOpNoThrow(op: Int, uid: Int, packageName: String): Int {
    calls++
    lastOp = op
    return answer()
  }
}

/** AppOpsManager double WITH MIUI's public static OP_AUTO_START field. */
class FakeAppOpsWithField(private val answer: Int) {
  var lastOp: Int? = null
  @Suppress("unused")
  fun checkOpNoThrow(op: Int, uid: Int, packageName: String): Int {
    lastOp = op
    return answer
  }
  companion object {
    @JvmField val OP_AUTO_START: Int = 20008
  }
}

/** AppOpsManager double whose checkOpNoThrow returns a non-int (vendor surprise). */
class FakeAppOpsWeird {
  @Suppress("unused")
  fun checkOpNoThrow(op: Int, uid: Int, packageName: String): String = "nope"
}

/** android.miui.AppOpsUtils double (private static, like a hidden member). */
class FakeAppOpsUtils {
  companion object {
    @Volatile var answer: () -> Any? = { 0 }
    @Volatile var calls = 0
    @JvmStatic
    @Suppress("unused")
    private fun getApplicationAutoStart(ctx: FakeContext?, pkg: String): Any? {
      calls++
      return answer()
    }
  }
}

/** A class that is "there" but lacks the method (HyperOS removed it / member blocked). */
class FakeAppOpsUtilsNoMethod

/** HiddenApiBypass double exposing ONLY the scoped lookup. */
class FakeHiddenApiBypass {
  companion object {
    @Volatile var lookups = 0
    @JvmStatic
    @Suppress("unused")
    fun getDeclaredMethod(clazz: Class<*>, methodName: String, vararg parameterTypes: Class<*>): java.lang.reflect.Method {
      lookups++
      return clazz.getDeclaredMethod(methodName, *parameterTypes)
    }
  }
}

class TestEnv(
  private val classes: Map<String, Class<*>> = emptyMap(),
  override val appOpsManager: Any? = null,
  override val contextClass: Class<*>? = FakeContext::class.java,
) : AutostartProbe.Env {
  val lookedUp = mutableListOf<String>()
  override fun findClass(name: String): Class<*>? {
    lookedUp.add(name)
    return classes[name]
  }
  override val context: Any? = FakeContext()
  override val uid: Int = 10123
  override val packageName: String = "com.example.app"
}

fun rom(kind: XiaomiRom, version: String? = null) = RomInfo(
  rom = kind,
  isXiaomiFamily = kind != XiaomiRom.NOT_XIAOMI,
  manufacturer = if (kind == XiaomiRom.NOT_XIAOMI) "samsung" else "Xiaomi",
  brand = if (kind == XiaomiRom.NOT_XIAOMI) "samsung" else "Redmi",
  versionName = version,
  versionCode = null,
  incremental = null,
  majorVersion = null,
  region = null,
  miuiOptimization = null,
  evidence = emptyList(),
)
