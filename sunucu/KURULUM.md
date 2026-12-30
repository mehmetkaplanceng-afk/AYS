# Azure'a Kurulum

AYS'yi Azure'daki küçük bir Ubuntu sunucusuna kurar. Sonunda adresi değişmeyen, `https` ile açılan bir AYS'n olur; bilgisayarının açık kalması gerekmez.

## 1. Şifreleri değiştir

Sunucuya bilgisayarındaki **deneme verileri** (`data/deneme2`) gider ve adres herkese açık olur. Önce `deneme.cmd` ile AYS'yi aç, genel yönetici olarak gir ve **bütün hesaplara** güçlü birer şifre ver:

- Kendi şifren: **Ayarlar > Şifremi değiştir**
- Diğerleri: **Kişiler** sayfasında kişiyi açıp yeni şifre belirle. İki apartmana da bak.

Sonra `deneme.cmd` penceresini kapat.

## 2. Azure hesabını aç

1. <https://azure.microsoft.com/free/students> adresinde öğrenci e-postanla kaydol. Kart istenmez.
2. <https://portal.azure.com> adresine gir.

## 3. Sunucuyu oluştur

**Virtual machines > Create > Virtual machine** yolunu izle. Aşağıda yazmayan ayarları olduğu gibi bırak.

| Alan | Seçim |
|---|---|
| Subscription | Azure for Students |
| Resource group | Create new: `ays` |
| Virtual machine name | `ays` |
| Region | Avrupa'dan biri. Hata verirse başka bölge dene |
| Availability options | No infrastructure redundancy required |
| Image | Ubuntu Server 24.04 LTS, **x64** |
| Size | `B1s` veya `B2ats_v2` (ücretsiz saatlere dahil) |
| Authentication type | SSH public key |
| Username | `azureuser` |
| SSH public key source | Generate new key pair |
| Inbound ports | SSH (22), HTTP (80), HTTPS (443) |

**Review + create > Create** de, açılan pencerede **Download private key and create resource**'a bas. İnen `.pem` dosyası sunucunun anahtarıdır: kimseyle paylaşma, GitHub'a koyma.

## 4. Adres ver

1. Sunucunun **Overview** sayfasında **DNS name** yanındaki bağlantıya bas.
2. **DNS name label** kutusuna boşta olan bir ad yaz (örneğin `ays-apartman`) ve kaydet.
3. Çıkan adresi not et: `ays-apartman.westeurope.cloudapp.azure.com` gibi.

## 5. AYS'yi gönder

Proje klasöründeki `sunucuya-gonder.cmd` dosyasını aç. İlk seferde adresi ve `.pem` dosyasını sorar, gerisini kendisi yapar. Bittiğinde `https://` adresini yazar.

Uygulamayı değiştirdiğinde aynı dosyayı yeniden aç. Yalnızca uygulama güncellenir, sunucudaki veriler kalır. Yeni sürüm açılmazsa önceki sürüme dönülür.

## 6. Son ayarlar

- **SSH'yi kendine aç:** Sunucunun **Networking** sayfasında 22 numaralı portun kuralında **Source**'u **My IP address** yap. İnternet adresin değişirse yeniden ayarlaman gerekir.
- **Harcamayı izle:** Sunucunun saatleri ücretsiz olsa da disk ve internet adresi krediden düşebilir. İlk günlerde **Cost Management** sayfasına bak.
- **Telefon:** Yeni adresi aç, AYS'yi kur ve bildirimleri aç.

## İşine yarayacak komutlar

Bağlanmak için (adresi değiştir):

```powershell
ssh -i "$env:USERPROFILE\.ssh\ays-sunucu.pem" azureuser@ays-apartman.westeurope.cloudapp.azure.com
```

| Sunucuda | Ne yapar |
|---|---|
| `systemctl status ays` | AYS çalışıyor mu? |
| `sudo journalctl -u ays -n 50` | Son kayıtlar |
| `sudo ays-yedek` | Hemen yedek alır |
| `sudo ls /var/backups/ays` | Yedekleri listeler |

Yedek her gece 04.30'da alınır, son 14'ü saklanır; AYS bu sırada birkaç saniye kapanır. Yedekler aynı sunucuda durur, sunucuyu silersen onlar da gider.

**Yedeğe dönmek için** dosya adını değiştirip sırayla çalıştır:

```bash
sudo ays-yedek
sudo systemctl stop ays
sudo sh -c 'zcat /var/backups/ays/aysdb-TARIH.mv.db.gz > /var/lib/ays/aysdb.mv.db'
sudo systemctl start ays
```

## Sorun çıkarsa

| Belirti | Bak |
|---|---|
| Sunucuya bağlanılamadı | Sunucu açık mı, 22 numaralı port senin adresine açık mı? |
| Sayfa açılmıyor veya sertifika hatası | 80 ve 443 numaralı portlar açık mı? `sudo journalctl -u caddy -n 50` |
| "Veritabanı yok" | `data/deneme2` klasörü duruyor mu? |

İşin bitince portaldan `ays` kaynak grubunu silersen sunucu, veriler ve yedekler kalıcı olarak gider ve harcama durur.
