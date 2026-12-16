import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

fun properties(name: String) = Properties().apply {
    val file = rootProject.file(name)
    if (file.exists()) file.inputStream().use(::load)
}

// Google's public test IDs. Real ones live in ads.properties, which stays out of the repo.
val testAppId = "ca-app-pub-3940256099942544~3347511713"
val testBannerId = "ca-app-pub-3940256099942544/9214589741"
val ads = properties("ads.properties")
val signing = properties("keystore.properties")

android {
    namespace = "com.jldevstudio.kpr.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "com.jldevstudio.kpr"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0.0"
    }

    androidResources {
        localeFilters += listOf("in", "en")
    }

    signingConfigs {
        if (signing.containsKey("storeFile")) {
            create("upload") {
                storeFile = rootProject.file(signing.getProperty("storeFile"))
                storePassword = signing.getProperty("storePassword")
                keyAlias = signing.getProperty("keyAlias")
                keyPassword = signing.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            manifestPlaceholders["adAppId"] = testAppId
            buildConfigField("String", "AD_APP_ID", "\"$testAppId\"")
            buildConfigField("String", "BANNER_ID", "\"$testBannerId\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("upload")
            val appId = ads.getProperty("appId", testAppId)
            manifestPlaceholders["adAppId"] = appId
            buildConfigField("String", "AD_APP_ID", "\"$appId\"")
            buildConfigField("String", "BANNER_ID", "\"${ads.getProperty("bannerId", testBannerId)}\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    dependenciesInfo {
        includeInApk = false
    }
}

dependencies {
    implementation(project(":kpr"))
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.ads)
    implementation(libs.ump)
}

// A signed build with test ads would earn nothing, so stop before it reaches the Play Store.
if (signing.containsKey("storeFile") && !ads.containsKey("bannerId")) {
    tasks.matching { it.name == "bundleRelease" }.configureEach {
        doFirst { throw GradleException("android/ads.properties needs appId and bannerId before a signed release.") }
    }
}
