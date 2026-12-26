package app.brushflow.util

/** `synchronized`, which shared code does not have. */
expect fun <T> locked(lock: Any, block: () -> T): T

expect fun nowMillis(): Long

/** The date and time where the user is, such as `2026-12-26 14:05`. */
expect fun stamp(): String
