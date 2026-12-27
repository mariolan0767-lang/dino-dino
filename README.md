# 🦖 DINO DINO — 3D Gerçek Zamanlı Multiplayer Tarayıcı Oyunu

Modern, renkli, yüksek FPS'li, gerçek zamanlı çok oyunculu (Socket.IO), 3D dinozor koşu oyunu (**Three.js + React + TypeScript + Node.js + Express + PostgreSQL**).

## ✨ Özellikler
- **3D Akıcı Oynanış:** Kaktüsler, kayalar, çukurlar ve uçan pterodaktiller; artan hız, zıplama buffering & coyote time, eğilme (fast-fall), mobil dokunmatik butonlar ve kaydırma (swipe).
- **Gerçek Zamanlı Multiplayer:** Genel & özel (6 haneli kodlu) odalar, aynı engel tohumu (`seed`) ile senkron yarış, rakiplerin 3D dinozorları ve kafalarının üzerinde canlı isim/skor etiketleri, oda içi sohbet, sıralama tablosu, yeniden yarış (rematch) ve 20 sn bağlantı kopma toleranslı otomatik yeniden bağlanma.
- **Dinozor Özelleştirme (54 Benzersiz Öğe / 10 Kategori):**
  - 8 Dinozor Türü: Klasik Yeşil, Mavi, Kırmızı, Mor, Buz, Ateş, Robot, Altın
  - Saç Modelleri, Şapkalar, Maskeler, Gözlükler, Boyun Aksesuarları, Sırt Aksesuarları, Kostümler, Renk Paletleri + Özel RGB Renk Seçici, Efsanevi & Mitik Auralar
  - 6 Nadirlik Seviyesi: Common, Uncommon, Rare, Epic, Legendary, Mythic
- **Güvenli Coin ve Ekonomi Sistemi:**
  - Her 1 saniye hayatta kalma = **1 Puan**
  - Her **50 Puan** = **50 COIN**
  - HMAC imzalı oyun oturumu (`startRun` → `finishRun`), sunucu tarafında süre/mesafe/engel doğrulaması, idempotent `coin_ledger` tablosu (aynı ödül iki kez verilemez).
- **Otomatik Pazartesi Haftalık Challenge & Random Reward Box:**
  - Her Pazartesi `00:00 UTC` otomatik yenilenen görev havuzu (`DINO SURVIVOR`, `ÇÖL MARATONU`, `DOKUNULMAZ KOŞUCU`, `KANYON EFSANESİ`)
  - Kutu animasyonu sadece sunucunun belirlediği sonucu gösterir (%45 / %25 / %16 / %9 / %4 / %1)
  - Aynı haftalık kutu ikinci kez alınamaz; zaten sahip olunan öğe çıkarsa otomatik coin telafisi verilir.
- **Global Liderlik Tablosu:** En yüksek skor, haftanın en iyileri, en çok oynayan, toplam mesafe + tıklanabilir oyuncu profilleri.
- **Hesap Sistemi & Güvenlik:** `bcryptjs` şifre hashleme, JWT oturum, `helmet`, `cors`, rate limiting, `zod` doğrulama, Socket.IO JWT handshake.
- **Türkçe & İngilizce Dil Desteği:** Ana menüden tek tıkla anlık geçiş (varsayılan: **Türkçe**).

---

## 💻 Yerel Geliştirme (Local)

```cmd
npm install --prefix server
npm install --prefix client
```

Geliştirme modunda iki ayrı terminalde:
```cmd
npm run dev:server
```
```cmd
npm run dev:client
```
> Not: Yerel ortamda `DATABASE_URL` boş bırakılırsa sunucu otomatik olarak `./server/data/pgdata` dizininde kalıcı gömülü PostgreSQL (**PGlite**) başlatır. Canlı (Render) ortamında gerçek **PostgreSQL** (`DATABASE_URL`) kullanılmalıdır.

---

## 🚀 Render Üzerinde Yayınlama Rehberi

### 1. GitHub'a Yükleme (Windows CMD Komutları)
Proje klasöründe CMD açıp sırayla çalıştırın:
```cmd
git init
git add .
git commit -m "DINO DINO v1.0 initial release"
git branch -M main
git remote add origin https://github.com/KULLANICI_ADIN/dino-dino.git
git push -u origin main
```

### 2. PostgreSQL Veritabanı Kurulumu (Render)
1. [Render Dashboard](https://dashboard.render.com) → **New +** → **PostgreSQL**
2. İsim: `dino-dino-db`, Bölge: size en yakın (örn. `Frankfurt (EU Central)`), Plan: `Free`
3. Oluştuğunda **Internal Database URL** değerini kopyalayın.

### 3. Web Service Kurulumu (Render)
1. Render Dashboard → **New +** → **Web Service** → GitHub reponuzu seçin.
2. **Runtime:** `Node`
3. **Build Command:**
   ```bash
   npm install --prefix server --omit=dev && npm install --prefix client && npm run build --prefix client
   ```
4. **Start Command:**
   ```bash
   node server/src/index.js
   ```
5. **Health Check Path:** `/api/health`

### 4. Environment Variables (Render)
| Anahtar | Değer |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Render PostgreSQL **Internal Database URL** |
| `JWT_SECRET` | En az 32 karakter rastgele güçlü gizli anahtar |
| `RUN_SIGNING_SECRET` | En az 32 karakter farklı rastgele gizli anahtar |
| `CORS_ORIGIN` | `https://alanadiniz.com,https://www.alanadiniz.com` |
| `PGSSL` | `auto` |

> Alternatif: Repodaki `render.yaml` dosyasını kullanarak Render'da **Blueprints** ile tek tıkla Web Service + PostgreSQL birlikte kurabilirsiniz!

### 5. Domain Bağlama & SSL/HTTPS
1. Render Web Service → **Settings** → **Custom Domains** → **Add Custom Domain** (`oyunalanadiniz.com` ve `www.oyunalanadiniz.com`).
2. Domain sağlayıcınızda (Cloudflare, GoDaddy, Namecheap vb.):
   - `www` için `CNAME` → `dino-dino.onrender.com`
   - Kök alan adı (`@`) için Render'ın gösterdiği `A` kaydını ekleyin.
3. DNS yayılımı tamamlanınca (genellikle 5-30 dk) Render **otomatik olarak ücretsiz Let's Encrypt SSL/HTTPS sertifikası** tanımlar ve HTTP trafiğini HTTPS'e yönlendirir.

### 6. Ücretsiz Plan Notları
- Render Free Web Service 15 dakika trafik almazsa uykuya geçer; ilk istekte ~30-50 saniyede uyanır.
- Gerçek zamanlı Socket.IO bağlantıları sunucu uyanık olduğu sürece aktiftir; kesintisiz 7/24 multiplayer için ileride **Starter ($7/ay)** plana geçebilirsiniz.
- Render Free PostgreSQL veritabanlarının süresi sınırlıdır (30 gün sonra yükseltemezseniz sıfırlanabilir); kalıcı veri için düzenli yedek veya uygun maliyetli **Basic Postgres** önerilir.
