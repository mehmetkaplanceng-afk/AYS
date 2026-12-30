# Render gibi Docker calistiran sunucular icin
FROM maven:3.9-eclipse-temurin-17 AS derleme
WORKDIR /kaynak
COPY pom.xml .
COPY src src
RUN mvn -q -DskipTests package && cp target/ays-*.jar ays.jar

FROM eclipse-temurin:17-jre
RUN useradd --uid 1000 --user-group --create-home ays
WORKDIR /ays
COPY --from=derleme /kaynak/ays.jar .
# Sinif arsivi, yavas islemcide acilisi kisaltir
RUN java -Djarmode=tools -jar ays.jar extract --destination uygulama \
 && java -XX:ArchiveClassesAtExit=ays.jsa -XX:+UseSerialGC -Dspring.context.exit=onRefresh \
      -Dspring.datasource.url=jdbc:h2:mem:hazirlik -Duser.language=tr -Duser.country=TR -jar uygulama/ays.jar \
 && rm ays.jar && mkdir data && chown ays:ays data
COPY sunucu/render-basla.sh basla.sh
USER ays
CMD ["bash", "basla.sh"]
