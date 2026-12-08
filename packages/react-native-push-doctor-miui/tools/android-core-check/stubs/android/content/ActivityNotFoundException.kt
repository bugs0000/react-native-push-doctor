package android.content

/** JVM-test stand-in with the real FQCN so SettingsOpener.classify() is exercised by name. */
class ActivityNotFoundException(message: String) : RuntimeException(message)
