# Multi-stage image for the backend.
# Build from the repository root: docker build -f backend/Dockerfile -t selab-backend .
# The context is the root because pom.xml copies ../frontend into the JAR.

# ---- Stage 1: build the JAR with the full JDK and Maven ----
FROM eclipse-temurin:17-jdk AS build
WORKDIR /src/backend

# Dependency layer first: these files change rarely, so as long as they are
# the same, Docker reuses the downloaded dependencies from the cache.
COPY backend/mvnw backend/pom.xml ./
COPY backend/.mvn .mvn
RUN sh mvnw -B -q dependency:go-offline

# Sources last: a change in Java code or the frontend only reruns from here.
COPY backend/src src
COPY frontend ../frontend
RUN sh mvnw -B -q -DskipTests package

# ---- Stage 2: runtime with only a JRE and the JAR ----
FROM eclipse-temurin:17-jre

# A fixed, unprivileged user; the JAR stays owned by root, so the process
# can read it but not change it.
RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app
WORKDIR /app
COPY --from=build /src/backend/target/selab-0.1.0.jar app.jar
USER 10001:10001

# The commit this image is built from, shown by /api/whoami. After the COPY,
# so a new commit alone does not throw away the layers above.
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}

EXPOSE 8080

# Healthy only when Spring says UP (actuator checks the database too).
# curl is part of the base image.
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=3 \
  CMD curl -fsS "http://localhost:${SERVER_PORT:-8080}/actuator/health" > /dev/null || exit 1

# Exec form: java is PID 1 and gets SIGTERM from docker stop directly.
# The heap is a share of the container's memory limit, not of the host's,
# leaving room for metaspace, threads and direct buffers.
# Extra flags can still be passed with JAVA_TOOL_OPTIONS.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/app.jar"]
