allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

// سكربت Gradle عام على الجهاز (init.gradle) يفرض jvmTarget = 1.8 على مهام Kotlin،
// فنعيدها إلى 17 لتطابق Java في التطبيق وكل الإضافات. projectsEvaluated يضمن التطبيق بعده.
gradle.projectsEvaluated {
    subprojects {
        tasks.matching { it.name.startsWith("compile") && it.name.endsWith("Kotlin") }.configureEach {
            withGroovyBuilder {
                "kotlinOptions" {
                    setProperty("jvmTarget", "17")
                }
            }
        }
    }
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
