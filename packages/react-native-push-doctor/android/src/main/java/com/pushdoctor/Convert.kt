package com.pushdoctor

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap

/** Kotlin Map/List <-> React Native Writable/Readable conversion. */
internal object Convert {
  fun toWritableMap(map: Map<String, Any?>): WritableMap {
    val out = Arguments.createMap()
    for ((k, v) in map) {
      put(out, k, v)
    }
    return out
  }

  fun toWritableArray(list: Iterable<Any?>): WritableArray {
    val out = Arguments.createArray()
    for (v in list) {
      when (v) {
        null -> out.pushNull()
        is Boolean -> out.pushBoolean(v)
        is Int -> out.pushInt(v)
        is Long -> out.pushDouble(v.toDouble())
        is Number -> out.pushDouble(v.toDouble())
        is String -> out.pushString(v)
        is Map<*, *> -> out.pushMap(toWritableMap(stringKeys(v)))
        is Iterable<*> -> out.pushArray(toWritableArray(v))
        is Array<*> -> out.pushArray(toWritableArray(v.asIterable()))
        else -> out.pushString(v.toString())
      }
    }
    return out
  }

  private fun put(out: WritableMap, k: String, v: Any?) {
    when (v) {
      null -> out.putNull(k)
      is Boolean -> out.putBoolean(k, v)
      is Int -> out.putInt(k, v)
      is Long -> out.putDouble(k, v.toDouble())
      is Number -> out.putDouble(k, v.toDouble())
      is String -> out.putString(k, v)
      is Map<*, *> -> out.putMap(k, toWritableMap(stringKeys(v)))
      is Iterable<*> -> out.putArray(k, toWritableArray(v))
      is Array<*> -> out.putArray(k, toWritableArray(v.asIterable()))
      else -> out.putString(k, v.toString())
    }
  }

  private fun stringKeys(m: Map<*, *>): Map<String, Any?> =
    m.entries.associate { (k, v) -> k.toString() to v }

  fun toMap(map: ReadableMap?): Map<String, Any?> {
    if (map == null) return emptyMap()
    val out = LinkedHashMap<String, Any?>()
    val it = map.keySetIterator()
    while (it.hasNextKey()) {
      val k = it.nextKey()
      out[k] = when (map.getType(k)) {
        ReadableType.Null -> null
        ReadableType.Boolean -> map.getBoolean(k)
        ReadableType.Number -> map.getDouble(k)
        ReadableType.String -> map.getString(k)
        ReadableType.Map -> toMap(map.getMap(k))
        ReadableType.Array -> toList(map.getArray(k))
      }
    }
    return out
  }

  fun toList(arr: ReadableArray?): List<Any?> {
    if (arr == null) return emptyList()
    return (0 until arr.size()).map { i ->
      when (arr.getType(i)) {
        ReadableType.Null -> null
        ReadableType.Boolean -> arr.getBoolean(i)
        ReadableType.Number -> arr.getDouble(i)
        ReadableType.String -> arr.getString(i)
        ReadableType.Map -> toMap(arr.getMap(i))
        ReadableType.Array -> toList(arr.getArray(i))
      }
    }
  }
}
