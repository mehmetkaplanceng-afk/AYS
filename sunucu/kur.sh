#!/bin/bash
# AYS'yi Ubuntu sunucuya kurar veya gunceller. sunucuya-gonder.cmd tarafindan calistirilir.
# Kullanim: sudo bash kur.sh ays-ornek.westeurope.cloudapp.azure.com
set -euo pipefail
cd "$(dirname "$0")"
ADRES="${1:-}"
VERI=/var/lib/ays/aysdb.mv.db

[ "$(id -u)" = 0 ] || { echo "Bu betik sudo ile calismali."; exit 1; }
[[ "$ADRES" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo "Gecersiz adres: $ADRES"; exit 1; }
# Bos veritabaniyla acilan AYS'de ilk kayit olan ziyaretci genel yonetici olurdu
[ -e "$VERI" ] || [ -e aysdb.mv.db ] || { echo "Veritabani yok, kurulum durduruldu."; exit 1; }

echo "== Programlar"
export DEBIAN_FRONTEND=noninteractive
if ! command -v java > /dev/null || ! command -v caddy > /dev/null; then
    apt-get update -q
    apt-get install -y -q openjdk-17-jre-headless caddy curl
fi
# Kucuk sunucuda bellek yetmezse AYS kapanmasin
if [ -z "$(swapon --show)" ]; then
    fallocate -l 1G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile > /dev/null
    swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== Dosyalar"
id ays > /dev/null 2>&1 || useradd --system --home-dir /var/lib/ays --shell /usr/sbin/nologin ays
install -d -o ays -g ays -m 700 /var/lib/ays
install -d -m 755 /opt/ays /etc/ays
install -m 755 yedek.sh /usr/local/bin/ays-yedek
install -m 644 ays.service ays-yedek.service ays-yedek.timer /etc/systemd/system/
if [ ! -e /etc/ays/ays.env ]; then
    # AYS yalnizca bu makineden erisilebilir; disariya Caddy acar
    cat > /etc/ays/ays.env <<AYAR
SERVER_ADDRESS=127.0.0.1
SPRING_DATASOURCE_URL="jdbc:h2:file:/var/lib/ays/aysdb;DB_CLOSE_DELAY=-1"
AYS_PUSH_CONTACT=https://$ADRES
AYAR
    chmod 600 /etc/ays/ays.env
fi
if [ -e "$VERI" ]; then
    [ ! -e /opt/ays/ays.jar ] || /usr/local/bin/ays-yedek
else
    install -o ays -g ays -m 600 aysdb.mv.db "$VERI"
fi
[ ! -e /opt/ays/ays.jar ] || cp /opt/ays/ays.jar /opt/ays/onceki.jar
install -m 644 ays.jar /opt/ays/ays.jar

cat > /etc/caddy/Caddyfile <<AYAR
$ADRES {
    encode gzip
    header Strict-Transport-Security "max-age=15552000"
    reverse_proxy 127.0.0.1:8081
}
AYAR

echo "== Baslatiliyor"
systemctl daemon-reload
systemctl enable -q ays caddy ays-yedek.timer
systemctl start ays-yedek.timer
systemctl restart ays caddy

calisiyor() {
    for _ in $(seq 60); do
        curl -fs -o /dev/null http://127.0.0.1:8081/api/auth/config && return 0
        sleep 2
    done
    return 1
}
if ! calisiyor; then
    journalctl -u ays -n 30 --no-pager
    if [ -e /opt/ays/onceki.jar ]; then
        echo "Yeni surum acilmadi, onceki surume donuluyor."
        cp /opt/ays/onceki.jar /opt/ays/ays.jar
        systemctl restart ays
    fi
    exit 1
fi
echo "AYS hazir: https://$ADRES"
