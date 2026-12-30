#!/bin/bash
# Render'in ucretsiz planinda disk kalici degildir: her acilista deneme verileri bastan yuklenir.
set -euo pipefail
GIZLI="${AYS_VERI:-/etc/secrets/ays-veri.txt}"

# Bos veritabaniyla acilan AYS'de ilk kayit olan ziyaretci genel yonetici olurdu
if [ ! -s data/aysdb.mv.db ]; then
    [ -s "$GIZLI" ] || { echo "Deneme verisi yok: Render'da ays-veri.txt gizli dosyasini ekleyin."; exit 1; }
    base64 -d "$GIZLI" | gunzip > data/gecici
    mv data/gecici data/aysdb.mv.db
fi

export SERVER_PORT="${PORT:-10000}"
export AYS_PUSH_CONTACT="${RENDER_EXTERNAL_URL:-mailto:ays@example.com}"
# Siteye yalnizca Render'in ic agindaki vekil uzerinden ulasilir
export SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES='10\.\d+\.\d+\.\d+|127\.0\.0\.1|0:0:0:0:0:0:0:1'
# X-Forwarded-For'da araya giren vekiller de gorunur; ziyaretcinin adresini Cloudflare bu baslikta verir
export SERVER_TOMCAT_REMOTEIP_REMOTEIPHEADER=CF-Connecting-IP
exec java -XX:SharedArchiveFile=ays.jsa -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xmx200m -Xss512k \
    -XX:MaxMetaspaceSize=170m -XX:ReservedCodeCacheSize=48m \
    -Duser.language=tr -Duser.country=TR -Duser.timezone=Europe/Istanbul -Dfile.encoding=UTF-8 \
    -jar uygulama/ays.jar
