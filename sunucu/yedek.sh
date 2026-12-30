#!/bin/bash
# Veritabaninin yedegini alir, son 14 yedegi saklar.
# Dosya acikken kopyalanirsa bozuk olabilir; bu yuzden AYS birkac saniye durdurulur.
set -euo pipefail
umask 077
KLASOR=/var/backups/ays
HEDEF="$KLASOR/aysdb-$(date +%Y%m%d-%H%M%S).mv.db"
mkdir -p "$KLASOR"

if systemctl is-active --quiet ays; then
    trap 'systemctl start ays' EXIT
    systemctl stop ays
fi
cp /var/lib/ays/aysdb.mv.db "$HEDEF"
gzip "$HEDEF"
find "$KLASOR" -name 'aysdb-*.mv.db.gz' | sort -r | tail -n +15 | xargs -r rm --
echo "Yedek alindi: $HEDEF.gz"
