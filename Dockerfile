# Render gibi Docker calistiran sunucular icin
FROM maven:3.9-eclipse-temurin-17 AS derleme
WORKDIR /kaynak
COPY pom.xml .
COPY src src
RUN mvn -q -DskipTests package && cp target/ays-*.jar ays.jar

FROM eclipse-temurin:17-jre
WORKDIR /ays
COPY --from=derleme /kaynak/ays.jar .
# Sinif arsivi, yavas islemcide acilisi kisaltir
RUN java -Djarmode=tools -jar ays.jar extract --destination uygulama \
 && java -XX:ArchiveClassesAtExit=ays.jsa -XX:+UseSerialGC -Dspring.context.exit=onRefresh \
      -Dspring.datasource.url=jdbc:h2:mem:hazirlik -Duser.language=tr -Duser.country=TR -jar uygulama/ays.jar \
 && rm ays.jar && mkdir data && chown 1000:1000 data
COPY sunucu/render-basla.sh basla.sh
# Temel goruntudeki yetkisiz kullanici; Render gizli dosyalari 1000 grubuna acar
USER 1000:1000
CMD ["bash", "basla.sh"]
