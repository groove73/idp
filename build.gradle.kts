plugins {
    java
    id("io.quarkus") version "3.25.0" apply false
}

allprojects {
    group = "com.csr.idp"
    version = "1.0.0-SNAPSHOT"

    repositories {
        mavenCentral()
        mavenLocal()
    }
}

subprojects {
    plugins.withId("io.quarkus") {
        tasks.withType<io.quarkus.gradle.tasks.QuarkusDev> {
            jvmArgs = listOf("--add-opens=java.base/java.lang=ALL-UNNAMED")
        }
    }
}


