import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.kotlin.jvm)
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions { jvmTarget = JvmTarget.JVM_17 }
}

dependencies {
    // Android ships org.json, so it adds nothing to the app.
    compileOnly(libs.json)
    testImplementation(libs.json)
    testImplementation(libs.junit)
}

val golden = rootDir.resolve("../web/tests/fixtures/kpr-golden.json")
tasks.test {
    inputs.file(golden)
    systemProperty("golden", golden.path)
}
