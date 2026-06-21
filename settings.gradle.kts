pluginManagement {
    repositories {
        mavenCentral()
        gradlePluginPortal()
        mavenLocal()
    }
}

plugins {
    val ioQuarkusVersion = "3.25.0"
    id("io.quarkus") version ioQuarkusVersion apply false
}

rootProject.name = "idp"

include("proto")
include("gateway")
include("identity")
include("auth-core")
include("security")
include("token")
include("audit")
