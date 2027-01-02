<div align="center">

<img src="src/main/resources/static/assets/app/icon-192.png" width="96" alt="AYS simgesi">

# AYS – Apartman Yönetim Sistemi

**Apartmanınız cebinizde.** Aidat, gider, duyuru, arıza ve ödeme bildirimi tek uygulamada.<br>
Tarayıcıda çalışır, Android ve iPhone'a siteden kurulur, telefona bildirim gönderir.

![Java 17](https://img.shields.io/badge/Java-17-123d36)
![Spring Boot 4.2](https://img.shields.io/badge/Spring_Boot-4.2-0f6b5c)
![Vanilla JavaScript](https://img.shields.io/badge/JavaScript-çatısız-b58449)
![PWA](https://img.shields.io/badge/PWA-kurulabilir-0f6b5c)
![120 test](https://img.shields.io/badge/test-120-3c9a72)

[Özellikler](#özellikler) · [Ekran görüntüleri](#ekran-görüntüleri) · [Hızlı başlangıç](#hızlı-başlangıç) · [Telefona kurulum](#telefona-kurulum) · [API](#api-dokümantasyonu)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/yonetici-koyu.png">
  <img src="docs/yonetici-acik.png" alt="Yöneticinin genel bakış ekranı: kasa bakiyesi, dairelerin ödeme durumu ve geciken aidatlar">
</picture>

## Neden AYS?

Çoğu apartmanda aidat bir defterde, dekontlar WhatsApp grubunda durur. Yönetici kimin ödediğini tek tek arar, borçlu listesini herkes görür.

| | Defter ve mesaj grubuyla | AYS ile |
|---|---|---|
| **Aidat ekleme** | Daire daire yazılır | Bütün dairelere 12 aya kadar tek işlemde |
| **Ödeme takibi** | Dekont aranır | Sakin bildirir, yönetici onaylar, kasa güncellenir |
| **Gizlilik** | Borçlu listesi ortadadır | Sakin yalnızca kendi dairesini görür |
| **Duyuru** | Mesajların arasında kaybolur | Telefona bildirim olarak düşer |
| **Toplantı** | Hesap elle çıkarılır | A4 rapor hazırdır |

## Ekran Görüntüleri

Görüntülerdeki kişiler ve apartmanlar uydurmadır.

### Telefonda sakin

<table>
  <tr>
    <td><img src="docs/telefon-genel.png" width="210" alt="Sakinin genel bakış ekranı"></td>
    <td><img src="docs/telefon-duyurular.png" width="210" alt="Duyurular"></td>
    <td><img src="docs/telefon-daire-plani.png" width="210" alt="Daire planı"></td>
    <td><img src="docs/telefon-talepler.png" width="210" alt="Arıza ve talepler"></td>
  </tr>
  <tr align="center">
    <td>Kendi borcu</td><td>Duyurular</td><td>Daire planı</td><td>Talepler</td>
  </tr>
</table>

### Bilgisayarda yönetici

| Yıllık aidat çizelgesi | Yazdırılabilir rapor |
|---|---|
| ![Yıllık aidat çizelgesi](docs/yillik-cizelge.png) | ![Aidat durum raporu](docs/rapor.png) |

## Bir Ödeme Nasıl İşler?

```mermaid
sequenceDiagram
    actor S as Sakin (telefon)
    participant A as AYS
    actor Y as Yönetici
    S->>A: "1.250 ₺ yatırdım" bildirir
    A-->>Y: Telefonuna bildirim gider
    Y->>A: Hesabı ve aidatı seçip onaylar
    A->>A: Bakiye ve aidat birlikte güncellenir
    A-->>S: "Ödemeniz onaylandı" bildirimi düşer
```

> AYS bankaya bağlanmaz ve kart bilgisi istemez. Ödeme bankadan yapılır, AYS'de yalnızca kaydı tutulur.

## Hızlı Başlangıç

```bash
git clone https://github.com/mehmetkaplanceng-afk/AYS.git
cd AYS
mvn spring-boot:run        # Windows'ta: .\baslat.cmd
```

`http://localhost:8081` adresini açıp kayıt olun; ilk kayıt olan kişi genel yönetici olur. Java 17 ve Maven 3.9 gerekir. Ayrıntılar [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma) bölümünde.

## Özellikler

### Genel
- 🔐 **Rol Tabanlı Kimlik Doğrulama** — Token tabanlı oturum yönetimi; ilk kayıt olan kullanıcı **Genel yönetici** olur. Sonrakiler kayıt olurken apartmanını ve dairesini seçer, apartman yöneticisi onaylayana kadar hiçbir bilgiyi göremez. Oturum, çıkış yapınca veya 7 gün sonra sona erer.
- 🏘️ **Birden Çok Apartman** — Her apartmanın dairesi, aidatı, gideri, hesabı, duyurusu ve yöneticisi ayrıdır; menüden apartman seçilir. Bir kişi birden çok apartmana üye olabilir.
- 📣 **Duyurular** — Yönetici duyuru yayınlar, isterse e-postayla da gönderir; okunmayanlar menüde sayıyla görünür.
- 🏢 **Daire Planı** — Daireler kat kat görünür. Sakin planda kendisinin ve yöneticinin dairesini ayırt eder, başkalarının ödeme durumunu göremez.
- 📲 **Telefona Kurulum** — Mağaza gerekmeden siteden Android ve iPhone'a kurulur, tarayıcı çubuğu olmadan açılır; bağlantı yokken bilgi ekranı gösterir.
- 🔔 **Telefon Bildirimleri** — Duyuru, ödeme onayı, talep ve aidat hatırlatması uygulama kapalıyken de gelir. İçerik şifreli gider; tutar, hatırlatma bildirimine yazılmaz.
- 🔑 **Şifre Değiştirme** — Her kullanıcı kendi şifresini değiştirebilir; diğer cihazlardaki oturumları kapanır.
- 📧 **Şifremi Unuttum** — E-postayla 30 dakika geçerli, tek kullanımlık şifre yenileme bağlantısı gönderilir.
- 🤖 **Google reCAPTCHA** — Giriş, kayıt ve şifremi unuttum formlarında robot doğrulaması.
- 🛡️ **Ek Güvenlik** — Deneme sınırı, JavaScript'in okuyamadığı oturum çerezi, veritabanında yalnızca özeti saklanan anahtarlar, güvenlik başlıkları (CSP vb.).
- 💾 **Kalıcı Dosya Veritabanı** — H2 dosya modu ile sunucu yeniden başlatıldığında veriler silinmez; `data/aysdb.mv.db` dosyasında saklanır.
- 📱 **Tek Sayfalık Uygulama** — Harici framework olmadan Vanilla JS ile yazılmış; telefonda menü alta iner, tablolar listeye dönüşür.
- 🌗 **Açık ve Koyu Tema** — Tema, satır sıklığı, menü genişliği ve hareket tercihi tarayıcıda hatırlanır.
- ⌨️ **Hızlı Arama** — `Ctrl K` ile sayfa, kayıt ve işlem arama.
- 🖨️ **Raporlar** — Gider, aidat, geciken aidat ve yıllık çizelge raporları; A4 yazdırma, yöneticiler için CSV indirme.

### Yönetici (Admin) Paneli
- 🏦 **Banka Hesabı & Kasa Yönetimi** — Apartman adına hesap ve kasa tanımlama, düzenleme, IBAN ve bakiye takibi. Seçilen hesabın yalnızca adı ve IBAN'ı sakinlere gösterilir.
- 📒 **Hesap Hareketleri** — Her hesabın giriş, çıkış ve iptal kayıtları; tarih ve tutara göre süzme.
- 📋 **Aidat Yönetimi** — Daire bazında aidat tahakkuku, hesap seçerek ödeme alma; tablo, yıllık çizelge ve daire görünümü. Çizelgede aidatlar son ödeme tarihinin ayına göre yerleştirilir.
- 🧾 **Toplu Aidat** — Bütün dairelere tek seferde, 12 aya kadar aidat ekleme; o ay aidatı olan daire atlanır.
- ⏰ **Aidat Hatırlatma** — Son ödemeye 3 gün kala ve gecikince haftada bir e-posta ve telefon bildirimi. Apartman bilgilerinden açılır, kapalı gelir.
- 🛠️ **Arıza ve Talepler** — Sakinlerin bildirdiği sorunları durum ve yanıtla takip etme.
- 📁 **Belgeler** — Karar, sözleşme ve fatura arşivi (dosya başına 10 MB); belge herkese veya yalnızca yönetime açılır.
- 💸 **Gider Yönetimi** — Kategori bazlı gider girişi, seçili hesaptan otomatik bakiye düşümü.
- ✅ **Ödeme Bildirimi Onay Sistemi** — Onaylarken paranın girdiği hesap ve ödemeyle kapanan aidatlar seçilir; hesap bakiyesi ve aidat durumu birlikte güncellenir.
- ↩️ **Yanlış Kaydı Geri Alma** — Yanlış alınan ödeme, aidat silinmeden iptal edilir. Silinen giderin tutarı hesaba geri eklenir, silinen ödenmiş aidatın tutarı hesaptan geri düşülür.
- 👥 **Kullanıcı Yönetimi** — Katılma isteklerini onaylama, yönetici yetkisi verme, kişileri dairelerine bağlama ve şifresini unutanlara yeni şifre belirleme. Yöneticinin oturduğu daire listelerde işaretli görünür.
- 🔒 **Swagger UI Koruması** — API dokümantasyonuna sadece oturum açmış admin kullanıcıları erişebilir (çerez tabanlı token doğrulama).

### Kullanıcı (Site Sakini) Paneli
- 📢 **Ödeme Bildirimi Gönderme** — Yatırılacak IBAN'ı görme, ödenen aidatları seçerek yönetime bildirme, onaylanmadan geri çekme; reddedilirse nedenini görme.
- 📊 **Kendi Aidatlarını Görüntüleme** — Yalnızca yöneticinin atadığı dairenin aidatları görünür; diğer dairelerin kayıtları sunucudan hiç gönderilmez.
- 📉 **Giderleri Görüntüleme** — Apartman ortak giderlerini salt okunur olarak izleme.
- 🛠️ **Arıza ve Talep Bildirme** — Bildirilen sorunu yalnızca gönderen ve yönetim görür.
- 📬 **Bildirim Geçmişi** — Gönderilen bildirimlerin onay durumunu (Bekliyor / Onaylandı / Reddedildi) takip etme.

---

## Teknoloji Yığını

| Katman | Teknoloji |
|---|---|
| **Backend** | Java 17, Spring Boot 4.2.1 |
| **Persistence** | Spring Data JPA, Hibernate, H2 (Dosya Modu) |
| **Güvenlik** | Spring Security Crypto (BCrypt), Token Tabanlı Auth |
| **API Docs** | SpringDoc OpenAPI 3 (Swagger UI) |
| **Doğrulama** | Jakarta Bean Validation |
| **Build** | Apache Maven 3.9 |
| **Frontend** | HTML5, Vanilla JavaScript (ES2020+), CSS3 |

---

## Proje Yapısı

```
AYS/
├── src/
│   ├── test/java/com/example/ays/               # API testleri
│   └── main/
│       ├── java/com/example/ays/
│       │   ├── config/
│       │   │   ├── BuildingAccessResolver.java # İsteğin apartmanı ve kişinin yetkisi
│       │   │   ├── SecurityHeadersFilter.java  # CSP ve diğer güvenlik başlıkları
│       │   │   ├── SessionCookieFilter.java    # Oturum çerezi ve CSRF koruması
│       │   │   └── SwaggerAuthFilter.java      # Swagger'ı admin'e kısıtlayan filtre
│       │   ├── controller/
│       │   │   ├── AuthController.java          # Kayıt, giriş, çıkış, şifre işlemleri
│       │   │   ├── BankAccountController.java   # Banka hesabı işlemleri (Admin)
│       │   │   ├── BankIntegrationController.java # Bakiye yükleme (Admin)
│       │   │   ├── DuesController.java          # Aidat yönetimi
│       │   │   ├── ExpenseController.java       # Gider yönetimi
│       │   │   ├── PaymentNotificationController.java # Ödeme bildirimleri
│       │   │   └── UserController.java          # Kullanıcılar, roller, şifre belirleme (Admin)
│       │   ├── dto/                             # İstek/Yanıt DTO'ları
│       │   ├── entity/                          # JPA Entity sınıfları
│       │   ├── enums/                           # Rol ve durum enum'ları
│       │   ├── exception/                       # Global hata yönetimi
│       │   ├── repository/                      # Spring Data JPA arayüzleri
│       │   └── service/                         # İş mantığı servisleri
│       └── resources/
│           ├── static/
│           │   ├── index.html                   # Tek sayfalık uygulama
│           │   ├── manifest.webmanifest, sw.js  # Telefona kurulum, çevrimdışı ekran ve bildirim
│           │   ├── tanitim.html, gizlilik.html  # Tanıtım ve kişisel veri sayfaları
│           │   ├── assets/                      # Site simgesi
│           │   ├── css/                         # Renk ve ölçü değişkenleri, yerleşim, bileşenler, baskı
│           │   └── js/
│           │       ├── app.js, router.js        # Kabuk, menü ve sayfa geçişleri
│           │       ├── core/                    # API, veri deposu, biçimlendirme, güvenli HTML
│           │       ├── ui/                      # Simge, tablo, form, pencere ve komut paleti
│           │       └── views/                   # Sayfalar
│           └── application.properties           # Uygulama yapılandırması
├── docs/                                        # Bu sayfadaki ekran görüntüleri
├── data/                                        # H2 kalıcı veritabanı dosyaları (Git'e dahil değil)
├── baslat.cmd                                   # Windows'ta uygulamayı başlatır
├── sunucu/, sunucuya-gonder.cmd               # Azure sunucusuna kurulum, güncelleme ve yedek
├── telefon.cmd                                  # Çalışan uygulamayı geçici https adresiyle telefona açar
├── pom.xml
└── README.md
```

---

## Kurulum ve Çalıştırma

### Gereksinimler

- Java 17 veya üzeri ve Maven 3.9
- İlk çalıştırmada bağımlılıkların indirilmesi için internet bağlantısı

Proje klasöründe `.tools/` varsa Java ve Maven oradan kullanılır, ayrıca kurulmaları gerekmez. Bu klasör boyutu nedeniyle Git'e dahil **değildir**; depoyu klonladıysanız Java ve Maven'i kendiniz kurmalısınız.

### 1. Depoyu Klonlayın

```bash
git clone https://github.com/mehmetkaplanceng-afk/AYS.git
cd AYS
```

### 2. Uygulamayı Başlatın

**Windows:** `baslat.cmd` dosyasına çift tıklayın veya terminalden çalıştırın:

```powershell
.\baslat.cmd
```

> Java, yolunda "ş" gibi harfler bulunan bir klasörden açılamayabiliyor. Betik bu yüzden proje klasörünü boş bir sürücü harfine (ör. `Z:`) bağlar ve uygulama durunca bağlantıyı kaldırır. Pencereyi doğrudan kapatırsanız sürücü, Windows oturumu kapanana kadar görünür; sonraki başlatmada yeniden kullanılır.

**macOS / Linux:**

```bash
mvn spring-boot:run
```

### 3. Uygulamaya Erişin

| Adres | Açıklama |
|---|---|
| `http://localhost:8081` | Ana uygulama arayüzü |
| `http://localhost:8081/swagger-ui.html` | API Dokümantasyonu (yalnızca genel yönetici) |

> **Veritabanı konsolu:** H2 Console veritabanına şifresiz erişim verdiği için kapalı gelir. Gerekirse `application.properties` içinde `spring.h2.console.enabled=true` yapıp uygulamayı yeniden başlatın, işiniz bitince tekrar kapatın. Adres: `http://localhost:8081/h2-console`, JDBC URL: `jdbc:h2:file:./data/aysdb`, Kullanıcı: `sa`, Şifre: *(boş)*

### 4. E-posta ve reCAPTCHA'yı Açın

Yönetici olarak giriş yapıp **Ayarlar** bölümünü açın (telefonda alttaki **Menü** içinde). Girilen bilgiler önce denenir, çalışmıyorsa kaydedilmez. Bu adım yapılmadan da uygulama çalışır; yalnızca şifre yenileme e-postası gönderilmez ve formlarda robot doğrulaması çıkmaz.

- **E-posta:** Gmail için 2 Adımlı Doğrulama açıkken bir [uygulama şifresi](https://myaccount.google.com/apppasswords) oluşturup yazın. Kaydederken kendi adresinize deneme e-postası gelir.
- **reCAPTCHA:** [Google reCAPTCHA](https://www.google.com/recaptcha/admin) sayfasında **v2, "Ben robot değilim"** türünde anahtar oluşturun, alan adlarına `localhost` ekleyin. İki anahtarı yazıp çıkan kutuyu işaretleyin.

Şifre ve gizli anahtar panelde bir daha gösterilmez, ancak `data/` klasöründeki veritabanında şifrelenmeden durur; bu klasörü kimseyle paylaşmayın.

> reCAPTCHA yüzünden kimse giremezse `application.properties` içinde `ays.recaptcha.enabled=false` yapıp uygulamayı yeniden başlatın.
>
> İnternete açacaksanız uygulamayı mutlaka HTTPS arkasında çalıştırın. Ters vekil (nginx, Cloudflare Tunnel vb.) aynı bilgisayardaysa ek ayar gerekmez. Başka bir bilgisayardaysa adresini `application.properties` içindeki `server.tomcat.remoteip.internal-proxies` satırına ekleyin; aksi halde deneme sınırı bütün ziyaretçileri tek adres sayar.

---

## Telefona Kurulum

Kurulum ve bildirimler güvenli bağlantı (https) ister. Kendi alan adınız yoksa ücretsiz ve geçici bir adres açabilirsiniz:

1. Bir kez `winget install Cloudflare.cloudflared` komutuyla cloudflared programını kurun.
2. `baslat.cmd` ile uygulamayı başlatın.
3. `telefon.cmd` dosyasını açın, çıkan `https://….trycloudflare.com` adresini telefonda açın. Adresin açılması 15 dakikayı bulabilir; `telefon.cmd` penceresini kapatmadan bekleyin. Bilgisayarda Edge ile açıp sayfaya sağ tıklayarak QR kodu da oluşturabilirsiniz.
4. **Android:** Chrome'da ⋮ menüsü, **Uygulamayı yükle**. **iPhone:** Safari'de **Paylaş**, **Ana Ekrana Ekle**.
5. Uygulamada **Ayarlar** (sakinde **Hesabım**) sayfasından **Bildirimleri aç**. iPhone'da iOS 16.4 veya üstü ve ana ekrandan açılmış uygulama gerekir.

> Bu adres internete açıktır ve yalnızca bilgisayarınız açıkken çalışır. Açmadan önce yönetici şifresinin güçlü olduğundan emin olun. Adres her seferinde değişir; uygulama yeni adresten yeniden kurulur, bildirim yeniden açılır. reCAPTCHA açıksa yeni adres Google'daki alan adlarına eklenmeden giriş yapılamaz.

Kalıcı kullanımda `application.properties` içindeki `ays.push.contact` satırına kendi adresinizi yazın. `gizlilik.html` genel bir metindir; gerçek kişilerin verileriyle kullanmadan önce apartmanın iletişim bilgilerini ekleyip bir uzmana gösterin.

### Kalıcı Adres

Geçici adres yerine AYS'yi Azure'daki küçük bir sunucuya kurabilirsiniz: [Azure'a Kurulum](sunucu/KURULUM.md).

---

## Rol Tabanlı Erişim

| İşlem | Genel yönetici | Apartman yöneticisi | Site sakini |
|---|:---:|:---:|:---:|
| Bütün apartmanlara erişim, apartman ekleme ve silme | ✅ | ❌ | ❌ |
| E-posta ve reCAPTCHA ayarları, Swagger UI | ✅ | ❌ | ❌ |
| Kendi apartmanında hesap, aidat, gider, duyuru, belge yönetimi | ✅ | ✅ | ❌ |
| Katılma isteği, ödeme bildirimi ve talepleri sonuçlandırma | ✅ | ✅ | ❌ |
| Apartman yöneticisi atama | ✅ | ✅ | ❌ |
| Bütün dairelerin aidatlarını görüntüleme | ✅ | ✅ | ❌ |
| Kendi dairesinin aidatlarını görüntüleme | ✅ | ✅ | ✅ |
| Daire planı, duyurular, giderler ve herkese açık belgeler | ✅ | ✅ | ✅ |
| Ödeme bildirimi gönderme | ❌ | ❌ | ✅ |
| Arıza ve talep oluşturma | ✅ | ✅ | ✅ |

> 🔑 Kişi onaylanınca yalnızca kendi dairesinin aidatlarını görür. Daireye bağlanmamış sakin hiçbir aidat göremez.
>
> **Eski sürümden geçiş:** İlk açılışta bütün kayıtlar "Apartmanım" adlı tek bir apartmana taşınır, kayıtlı kişiler onaylı üye olur. Adını **Apartman bilgileri** sayfasından değiştirebilirsiniz. Güncellemeden önce `data/` klasörünü yedekleyin.
>
> Şifresini unutan kullanıcı e-postayla yeni şifre belirler; e-posta ayarlanmadıysa bir yönetici yenileyebilir (apartman yöneticisi, yalnızca kendi apartmanına kayıtlı sakinler için). E-posta ayarlanmadan tek yönetici şifresini unutursa sisteme girilemeyeceği için en az iki genel yönetici tanımlamanız önerilir.

### Deneme Sınırları

| İşlem | Sınır |
|---|---|
| Hatalı giriş | 15 dakikada hesap başına 5, bağlantı adresi (IP) başına 30 |
| Mevcut şifreyi yanlış girme | 15 dakikada 5 |
| Şifre yenileme e-postası | Saatte adres başına 3, IP başına 10 |
| Kayıt | Saatte IP başına 10 |

Sınır aşılınca `429` döner; sayaçlar uygulama yeniden başlayınca sıfırlanır. Yeni şifreler en az 8 karakter olmalıdır.

---

## API Dokümantasyonu

Swagger UI, oturum açmış genel yöneticiler için `http://localhost:8081/swagger-ui.html` adresinde mevcuttur.

### Temel Uç Noktalar

Birden çok apartmana erişebilen kişi, apartmana ait isteklerde `X-Building-Id` başlığını göndermelidir. "Yönetici" hem genel yöneticiyi hem o apartmanın yöneticisini, "Admin" yalnızca genel yöneticiyi anlatır.

<details>
<summary>Bütün uç noktaları göster</summary>

```
GET    /api/auth/config                Giriş ekranı ayarları (reCAPTCHA site anahtarı, apartman adları)
POST   /api/auth/register              Yeni kullanıcı kaydı
POST   /api/auth/login                 Giriş (token döner)
POST   /api/auth/logout                Çıkış (token geçersiz olur)
POST   /api/auth/password              Kendi şifresini değiştir (yeni token döner)
POST   /api/auth/forgot-password       Şifre yenileme e-postası iste
POST   /api/auth/reset-password        E-postadaki anahtarla yeni şifre belirle

GET    /api/users                      Kullanıcıları listele (Yönetici)
GET    /api/users/me                   Kendi bilgileri ve apartmanları (Giriş yapan herkes)
POST   /api/users/{id}/apartment       Kişiyi bir daireye bağla (Yönetici)
POST   /api/users/{id}/role            Rol değiştir (Yönetici)
POST   /api/users/{id}/password        Kullanıcıya yeni şifre belirle (Yönetici)

POST   /api/users/{id}/approve         Katılma isteğini onayla (Yönetici)
DELETE /api/users/{id}                 İsteği reddet veya kişiyi apartmandan çıkar (Yönetici)

POST   /api/buildings                  Apartman ekle (Admin)
PUT    /api/buildings/{id}             Apartman bilgilerini düzenle (Yönetici)
DELETE /api/buildings/{id}             Boş apartmanı sil (Admin)
POST   /api/buildings/{id}/join        Apartmana katılma isteği gönder
GET    /api/apartments                 Daireler, ödeme bilgisi olmadan (Üyeler)
POST   /api/apartments                 Daire ekle (Yönetici)
DELETE /api/apartments/{id}            Kullanılmayan daireyi sil (Yönetici)

GET    /api/announcements              Duyurular (Üyeler); POST, PUT, DELETE (Yönetici)
GET    /api/requests                   Talepler (sakin yalnızca kendininkileri görür)
POST   /api/requests                   Talep oluştur
PUT    /api/requests/{id}              Durum ve yanıt yaz (Yönetici)
GET    /api/documents                  Belgeler (Üyeler); POST, PUT, DELETE (Yönetici)
GET    /api/documents/{id}/file        Belgeyi indir

GET    /api/push/key                   Bildirim aboneliği için açık anahtar (Giriş yapan herkes)
POST   /api/push/subscriptions         Bu cihaza bildirim gönder; DELETE ile kapatılır
POST   /api/push/test                  Kendi cihazlarına deneme bildirimi gönder

GET    /api/settings                   E-posta ve reCAPTCHA ayarları, şifreler hariç (Admin)
PUT    /api/settings/mail              Deneme e-postası gönder, çalışırsa kaydet (Admin)
PUT    /api/settings/recaptcha         Anahtarları dene, çalışırsa kaydet (Admin)
DELETE /api/settings/{mail|recaptcha}  Özelliği kapat, bilgileri sil (Admin)

GET    /api/bank-accounts              Banka hesaplarını listele (Yönetici)
POST   /api/bank-accounts              Yeni hesap ekle (Yönetici)
GET    /api/bank-accounts/payment-targets  Aidatın yatırılacağı hesapların adı ve IBAN'ı
PUT    /api/bank-accounts/{id}         Hesap adını ve IBAN'ı düzenle (Yönetici)
GET    /api/bank-accounts/{id}/transactions  Hesap hareketleri (Yönetici)
DELETE /api/bank-accounts/{id}         Hareket görmemiş hesabı sil (Yönetici)
POST   /api/bank-integrations/top-up   Hesaba para yükle (Yönetici)

GET    /api/dues                       Aidatları listele (sakin yalnızca kendi dairesininkileri görür)
POST   /api/dues                       Aidat oluştur (Yönetici)
POST   /api/dues/bulk                  Bütün dairelere aidat ekle (Yönetici)
POST   /api/dues/reminders             Gecikenlere e-posta ve bildirim gönder (Yönetici)
POST   /api/dues/{id}/pay              Aidatı seçilen hesaba tahsil et (Yönetici)
POST   /api/dues/{id}/cancel-payment   Alınan ödemeyi iptal et (Yönetici)
DELETE /api/dues/{id}                  Aidatı sil, ödenmişse tutarı hesaptan düş (Yönetici)

GET    /api/expenses                   Giderleri listele (Giriş yapan herkes)
POST   /api/expenses                   Gider ekle (Yönetici)
DELETE /api/expenses/{id}              Gideri sil, tutarı hesaba geri ekle (Yönetici)

GET    /api/notifications              Bildirimleri listele (sakin yalnızca kendininkileri görür)
POST   /api/notifications              Ödeme bildirimi gönder (User)
DELETE /api/notifications/{id}         Onay bekleyen bildirimi geri çek (Gönderen)
POST   /api/notifications/{id}/approve Bildirimi onayla, tutarı hesaba işle (Yönetici)
POST   /api/notifications/{id}/reject  Bildirimi reddet (Yönetici)
```

</details>

---

## Geliştirme Notları

### Varsayılan Yapılandırma (`application.properties`)

```properties
spring.datasource.url=jdbc:h2:file:./data/aysdb;DB_CLOSE_DELAY=-1
spring.datasource.username=sa
spring.datasource.password=
spring.jpa.hibernate.ddl-auto=update
server.port=8081
ays.session.max-age=7d
ays.password-reset.max-age=30m
ays.recaptcha.enabled=true
```

### Testler

Testler bellek içi bir veritabanı kullanır, `data/` klasörüne dokunmaz.

```bash
mvn test            # Windows'ta: .\baslat.cmd test
```

### MySQL'e Geçiş (İsteğe Bağlı)

`application.properties` dosyasındaki aşağıdaki satırları değiştirin:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/aysdb?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=UTC
spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
spring.datasource.username=root
spring.datasource.password=SIFRENIZ
```

`pom.xml`'e MySQL connector bağımlılığını ekleyin:

```xml
<dependency>
    <groupId>com.mysql</groupId>
    <artifactId>mysql-connector-j</artifactId>
    <scope>runtime</scope>
</dependency>
```

---

## Lisans

MIT License — Dilediğiniz gibi kullanabilir ve değiştirebilirsiniz.
