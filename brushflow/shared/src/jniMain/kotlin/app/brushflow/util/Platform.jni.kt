package app.brushflow.util

actual fun <T> locked(lock: Any, block: () -> T): T = synchronized(lock, block)

actual fun nowMillis(): Long = System.currentTimeMillis()
