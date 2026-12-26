package app.brushflow.util

actual fun <T> locked(lock: Any, block: () -> T): T = synchronized(lock, block)

actual fun nowMillis(): Long = System.currentTimeMillis()
actual fun stamp(): String = java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"))
