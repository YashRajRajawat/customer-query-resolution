FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /build
COPY pom.xml mvnw ./
COPY .mvn/wrapper/maven-wrapper.properties .mvn/wrapper/
COPY src/ src/
RUN sed -i 's/\r$//' mvnw && sh mvnw -B -ntp verify

FROM eclipse-temurin:25-jre-noble
# Apply runtime security updates and enforce the Ubuntu USN-9867-1 minimum.
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get -y --no-install-recommends upgrade \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' login)" ge '1:4.13+dfsg1-4ubuntu3.4' \
    && dpkg --compare-versions "$(dpkg-query -W -f='${Version}' passwd)" ge '1:4.13+dfsg1-4ubuntu3.4' \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /build/target/backend-*.jar /app/backend.jar
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/backend.jar", "--spring.profiles.include=render"]
