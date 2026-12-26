plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.compose)
}

kotlin {
    android {
        namespace = "app.brushflow.shared"
        compileSdk { version = release(37) { minorApiLevel = 1 } }
        minSdk = 29
        androidResources.enable = true
    }
    // The same screens on a computer, to run, test and photograph them without a tablet.
    jvm()

    sourceSets {
        commonMain.dependencies {
            api(libs.runtime)
            api(libs.foundation)
            api(libs.ui)
            implementation(libs.resources)
            implementation(libs.coroutines.core)
            api(libs.serialization.json)
        }
        // The engine through JNI, the same on Android and on a computer.
        val jniMain by creating { dependsOn(commonMain.get()) }
        androidMain {
            dependsOn(jniMain)
            dependencies { implementation(libs.activity.compose) }
        }
        jvmMain {
            dependsOn(jniMain)
            dependencies {
                implementation(compose.desktop.currentOs)
                implementation(libs.coroutines.swing)
            }
        }
        jvmTest.dependencies {
            implementation(kotlin("test"))
            implementation(libs.ui.test)
        }
    }
}

compose.resources { packageOfResClass = "app.brushflow.res" }

val engineLibrary = rootProject.layout.projectDirectory.dir("engine/target/release").asFile.path

compose.desktop.application {
    mainClass = "app.brushflow.DesktopKt"
    jvmArgs("-Dbrushflow.engine=$engineLibrary")
}

tasks.withType<Test>().configureEach {
    systemProperty("brushflow.engine", engineLibrary)
    systemProperty("shots", providers.gradleProperty("shots").getOrElse(""))
    maxHeapSize = "3g"
}
