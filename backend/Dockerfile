FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /build
COPY pom.xml mvnw ./
COPY .mvn/wrapper/maven-wrapper.properties .mvn/wrapper/
COPY src/ src/
RUN sed -i 's/\r$//' mvnw && sh mvnw -B -ntp verify

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
COPY --from=build /build/target/backend-*.jar /app/backend.jar
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/backend.jar", "--spring.profiles.include=render"]
