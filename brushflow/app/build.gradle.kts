plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "app.brushflow.android"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    defaultConfig {
        applicationId = "app.brushflow"
        minSdk = 29
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
        providers.gradleProperty("abi").orNull?.let { ndk.abiFilters += it }
    }
    packaging { jniLibs { useLegacyPackaging = false } }
    // Test builds are signed with a key of their own, given on the command line. The store's key never comes near this file.
    val testKey = providers.gradleProperty("testKey").orNull
    if (testKey != null) signingConfigs.create("test") {
        storeFile = file(testKey)
        storePassword = "brushflow-test"
        keyAlias = "test"
        keyPassword = "brushflow-test"
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("test")
        }
    }
}

dependencies {
    implementation(project(":shared"))
    implementation(libs.activity.compose)
    implementation(libs.coroutines.core)
    implementation(libs.serialization.json)
}
