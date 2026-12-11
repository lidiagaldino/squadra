FROM eclipse-temurin:21-jdk-alpine AS build

WORKDIR /workspace

COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
COPY src/ src/

RUN chmod +x mvnw \
    && ./mvnw --batch-mode --no-transfer-progress -DskipTests package

FROM eclipse-temurin:21-jre-alpine AS runtime

WORKDIR /work

RUN addgroup -S squadra \
    && adduser -S -G squadra squadra

COPY --from=build --chown=squadra:squadra /workspace/target/quarkus-app/lib/ ./lib/
COPY --from=build --chown=squadra:squadra /workspace/target/quarkus-app/quarkus-run.jar ./
COPY --from=build --chown=squadra:squadra /workspace/target/quarkus-app/app/ ./app/
COPY --from=build --chown=squadra:squadra /workspace/target/quarkus-app/quarkus/ ./quarkus/

ENV QUARKUS_HTTP_HOST=0.0.0.0
ENV QUARKUS_HTTP_PORT=8081

EXPOSE 8081

USER squadra

ENTRYPOINT ["java", "-jar", "quarkus-run.jar"]
