# Upgrade Plan: SchoolPay (20260705124513)

- **Generated**: 2026-07-05 12:45:13
- **HEAD Branch**: main
- **HEAD Commit ID**: N/A

## Available Tools

**JDKs**
- Java 25.0.2: C:\Program Files\Java\jdk-25.0.2\bin (available)
- Java 25.0.2: C:\Users\hp\.jdks\openjdk-25.0.2\bin (available)
- Java 21: **<TO_BE_INSTALLED>** (required by step 1)

**Build Tools**
- Maven Wrapper: 3.9.16 (available, compatible with Java 21)
- Local Maven: not found

## Guidelines

- Upgrade the backend runtime to the latest LTS Java version (Java 21) while preserving current Spring Boot 3.5.16 compatibility.
- Keep changes minimal and restricted to the backend Maven module unless additional compatibility work is required.

> Note: You can add any specific guidelines or constraints for the upgrade process here if needed, bullet points are preferred.

## Options

- Working branch: appmod/java-upgrade-20260705124513
- Run tests before and after the upgrade: true

## Upgrade Goals

- Java 21

## Technology Stack

| Technology/Dependency | Current | Min Compatible | Why Incompatible |
| --------------------- | ------- | -------------- | ---------------- |
| Java | 17 | 21 | User requested latest LTS runtime upgrade |
| Spring Boot | 3.5.16 | 3.5.16 | Supports Java 21; no Spring Boot version change required |
| Maven Wrapper | 3.9.16 | 3.9.16 | Compatible with Java 21 |
| maven-compiler-plugin | managed by Spring Boot parent | 3.11+ recommended | Managed plugin should work, but Java 21 compilation requires proper JDK target |

## Derived Upgrades

- Update `<java.version>` from 17 to 21 in `backend/pom.xml` to satisfy the requested Java target.
- No Spring Boot parent upgrade is required because `spring-boot-starter-parent:3.5.16` already supports Java 21.
- The Maven wrapper version is already sufficient for Java 21; no wrapper upgrade is needed.

## Impact Analysis

### Dependency Changes

| File | Dependency | Current | Action | Target | Reason |
|------|-----------|---------|--------|--------|--------|
| backend/pom.xml | `<java.version>` | 17 | upgrade | 21 | Align project compile/runtime target with latest LTS |

### Source Code Changes

No source code changes are required at this time. The current backend source does not contain explicit JDK-17-only APIs or deprecated package imports that require rewrite for Java 21.

### Configuration Changes

No non-build configuration changes are required.

### CI/CD Changes

No CI/CD files were identified in the backend Maven module that require update for this Java-only runtime upgrade.

### Risks & Warnings

- **Baseline skip risk**: The current project uses `java.version` 17, but Java 17 is not installed on the host. Baseline compilation and tests with the current runtime will be skipped because the exact base JDK is unavailable.
- **Runtime compatibility risk**: Spring Boot 3.5.16 supports Java 21, but project-specific code may reveal runtime behaviors not caught by compile-time checks. Final full test execution is required to validate the upgrade.
- **Uncommitted work**: Local changes were stashed before plan generation. Ensure the upgrade branch applies cleanly after branch creation.

## Upgrade Steps

- Step 1: Setup Environment
  - **Rationale**: Java 21 is required to compile and validate the requested runtime upgrade, and it is not currently installed on the host.
  - **Changes to Make**: Install Java 21 and verify the backend Maven wrapper remains functional with it.
  - **Verification**: `backend\mvnw -q -version` with JDK 21, expected success.

- Step 2: Setup Baseline
  - **Rationale**: Verify the current project state before making changes, but this will be skipped because Java 17 is not available on the host.
  - **Changes to Make**: None.
  - **Verification**: skipped.

- Step 3: Upgrade Java runtime target
  - **Rationale**: Apply the minimal required build configuration change to target Java 21.
  - **Changes to Make**: Update `backend/pom.xml` `<java.version>` from 17 to 21.
  - **Verification**: `backend\mvnw -q -DskipTests clean test-compile` with JDK 21, expected SUCCESS.

- Step 4: Final Validation
  - **Rationale**: Ensure the upgraded runtime target compiles and all backend tests pass under Java 21.
  - **Changes to Make**: None additional unless test failures reveal compatibility issues.
  - **Verification**: `backend\mvnw -q clean test` with JDK 21, expected SUCCESS.
