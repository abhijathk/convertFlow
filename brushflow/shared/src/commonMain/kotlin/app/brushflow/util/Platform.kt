package app.brushflow.util

/** `synchronized`, which shared code does not have. */
expect fun <T> locked(lock: Any, block: () -> T): T

expect fun nowMillis(): Long
