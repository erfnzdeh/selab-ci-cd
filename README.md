# سامانه مدیریت درس و تکلیف

[![CI/CD](https://github.com/erfnzdeh/selab-ci-cd/actions/workflows/ci.yml/badge.svg?branch=experiment/ci-cd)](https://github.com/erfnzdeh/selab-ci-cd/actions/workflows/ci.yml)

پروژه پایه آزمایشگاه مهندسی نرم‌افزار دانشگاه شریف: یک سامانه کوچک مدیریت درس و
تکلیف با رابط کاربری فارسی و راست‌به‌چپ، API مبتنی بر Spring Boot و پایگاه داده
جاسازی‌شده H2.

## درباره سیستم

این برنامه برای تمرین‌های آزمایشگاهی طراحی شده است و یک محصول واقعی نیست.
احراز هویت واقعی ندارد؛ به‌جای آن از «کاربر آزمایشی» استفاده می‌شود و نقش هر
کاربر از طریق انتخابگر بالای صفحه تعیین می‌شود.

قابلیت‌های اصلی:

- **استاد**: ساخت و انتشار درس، ساخت و انتشار تکلیف، ثبت اعلان، مشاهده پاسخ‌ها،
  ثبت نمره و بازخورد، مشاهده گزارش‌ها.
- **دانشجو**: مشاهده درس‌های منتشرشده، ثبت‌نام در درس، مشاهده تکالیف، ارسال پاسخ
  متنی یا نشانی اینترنتی، مشاهده نمره و بازخورد.
- **اعلان‌ها**: هر اعلان برای دانشجویان ثبت‌نام‌شده همان درس ثبت می‌شود.
- **گزارش‌ها**: تعداد ثبت‌نام هر درس و درصد پاسخ‌گویی هر تکلیف.

نکات رفتاری:

- تمام متن‌های کاربری فارسی و کل رابط کاربری راست‌به‌چپ است.
- شناسه‌ها و نام‌های فنی در کد انگلیسی هستند.
- تقویم شمسی پیاده‌سازی نشده و تاریخ‌ها به‌صورت میلادی نمایش داده می‌شوند.
- داده‌های نمونه هنگام اولین اجرا ساخته می‌شوند و با هر بار اجرای مجدد برنامه
  (پایگاه داده در حافظه) از نو ساخته می‌شوند.
- رابط کاربری از همان ابتدا داخل فایل JAR قرار می‌گیرد؛ نیازی به Node.js یا
  مرحله build جداگانه برای فرانت‌اند نیست.

### پشته فناوری

| مؤلفه | نسخه |
| --- | --- |
| Java | 17 |
| Spring Boot | 4.1.2 |
| Maven | 3.9.16 (از طریق Maven Wrapper) |
| JUnit | 6.1.3 |
| Cucumber | 8.0.4 (فقط در پروفایل BDD) |
| پایگاه داده | H2 جاسازی‌شده |
| فرانت‌اند | HTML/CSS/JavaScript خالص، بدون build |

## ساختار و معماری پروژه

معماری کلی، یک برنامه تک‌ماژولی Spring Boot با لایه‌بندی ساده است:

```
کنترلرها (web)  ->  سرویس‌ها (service)  ->  مخزن‌ها (repository)  ->  H2
                         |
                    دامنه (domain)
```

```
SELAB-Case-Study/
├─ frontend/                      رابط کاربری اصلی (فقط HTML/CSS/JS)
│  ├─ index.html                  صفحه اصلی با lang="fa" و dir="rtl"
│  ├─ assets/styles.css
│  └─ src/
│     ├─ main.js                  مسیریابی hash و راه‌اندازی
│     ├─ api.js                   فراخوانی نشانی‌های /api
│     ├─ state.js                 کاربر آزمایشی و وضعیت نشست
│     ├─ dom.js  format.js        کمک‌تابع‌های DOM و قالب‌بندی
│     └─ views/                   صفحه‌های درس‌ها، درس، تکلیف، نمرات، گزارش‌ها
├─ backend/                       پروژه Maven و API
│  ├─ mvnw  mvnw.cmd              Maven Wrapper
│  ├─ .mvn/                       تنظیمات محلی Maven
│  ├─ pom.xml
│  └─ src/
│     ├─ main/java/ir/ac/sharif/selab/
│     │  ├─ domain/               موجودیت‌ها و enumها
│     │  ├─ repository/           رابط‌های Spring Data JPA
│     │  ├─ service/              قواعد کسب‌وکار
│     │  ├─ web/                  کنترلرها، DTOها و مدیریت خطا
│     │  └─ config/               داده‌های نمونه
│     ├─ main/resources/application.yml
│     └─ test/                    تست‌های پایه، رگرسیون و آزمایش‌ها
├─ scripts/                       اسکریپت‌های اختیاری start/stop
├─ docs/labs/                     شرح دامنه آزمایش‌ها برای دانشجو
└─ README.md
```

نکته‌های معماری:

- کنترلرها نازک هستند و منطق کسب‌وکار در `service` قرار دارد.
- ارتباط با پایگاه داده از طریق رابط‌های `repository` انجام می‌شود.
- `frontend/` تنها منبع رابط کاربری است و هنگام `mvn package` همان فایل‌ها داخل
  مسیر `static/` فایل JAR کپی می‌شوند؛ نسخه دومی از UI وجود ندارد.
- API نسبی است (`/api/...`) و در حالت ساده از همان میزبان Spring Boot سرویس
  می‌شود؛ بنابراین CORS لازم نیست.
- چهار ناحیه آموزشی عمداً ساده و قابل بازآرایی در `service` قرار دارند:
  `SubmissionService`، `AnnouncementService`، `AssignmentService` و `GradeScale`.
  رفتار آن‌ها با تست‌های رگرسیون محافظت می‌شود.

### مجموعه تست‌ها

| مجموعه | مسیر | پروفایل | کاربرد |
| --- | --- | --- | --- |
| Smoke | `src/test/java` | بدون پروفایل | اجرای برنامه و داده‌های نمونه |
| Regression | `src/test/java/.../regression` | بدون پروفایل | ثابت نگه‌داشتن رفتار نواحی آموزشی |
| TDD | `src/test/experiments/tdd` | `-Ptdd` | تمرین قواعد ثبت‌نام |
| Coverage | `src/test/experiments/coverage` | `-Pcoverage` | پوشش نمره‌دهی و گزارش |
| BDD | `src/test/experiments/bdd` | `-Pbdd` | سناریوهای ارسال و بررسی تکلیف |

هر پروفایل فقط مجموعه خودش را اجرا می‌کند و مجموعه‌ها به هم وابسته نیستند.

## پیش‌نیازها

برای اجرای حالت ساده فقط موارد زیر لازم است:

1. **JDK 17** (مثلاً Eclipse Temurin 17) و قرار داشتن `java` روی `PATH`.
2. **اتصال اینترنت** در اولین اجرا برای دانلود Maven و وابستگی‌ها.
3. یک **مرورگر وب** جدید.

موارد زیر لازم نیستند:

- نصب جداگانه Maven (از Maven Wrapper استفاده می‌کنیم)
- Node.js یا npm
- Docker یا Kubernetes
- پایگاه داده جداگانه (H2 جاسازی‌شده است)

بررسی نصب Java:

```
java -version
```

باید نسخه ۱۷ را نشان دهد. اگر چند نسخه Java نصب است، مطمئن شوید `JAVA_HOME` یا
`PATH` به JDK 17 اشاره می‌کند.

Docker و PostgreSQL فقط در آزمایش زیرساخت جداگانه (خارج از این نسخه پایه) لازم
می‌شوند.

## نصب و اجرا

### ۱. دریافت پروژه

پروژه را با Git بگیرید یا پوشه را از حالت فشرده خارج کنید. سپس وارد پوشه پروژه
شوید. مسیر پوشه می‌تواند شامل فاصله باشد؛ دستورها از داخل `backend/` اجرا
می‌شوند.

### ۲. اجرا با Maven Wrapper

ویندوز (PowerShell):

```
cd backend
.\mvnw.cmd spring-boot:run
```

مک یا لینوکس:

```
cd backend
./mvnw spring-boot:run
```

سپس مرورگر را باز کنید:

```
http://localhost:8080
```

در بالای صفحه، کاربر آزمایشی (استاد یا دانشجو) را انتخاب کنید. داده‌های نمونه
شامل دو استاد و چهار دانشجو است.

### ۳. ساخت JAR و اجرای آن

ویندوز:

```
cd backend
.\mvnw.cmd clean package
java -jar target\selab-0.1.0.jar
```

مک یا لینوکس:

```
cd backend
./mvnw clean package
java -jar target/selab-0.1.0.jar
```

### ۴. اجرا با اسکریپت‌های آماده (اختیاری)

ویندوز:

```
scripts\start.bat
scripts\stop.bat
```

مک یا لینوکس (یک بار اجازه اجرا بدهید):

```
chmod +x scripts/start.sh scripts/stop.sh
scripts/start.sh
scripts/stop.sh
```

این اسکریپت‌ها در صورت نبودن JAR آن را می‌سازند و پورت را از متغیر `SERVER_PORT`
می‌خوانند.

### ۵. تنظیمات

| متغیر | مقدار پیش‌فرض | توضیح |
| --- | --- | --- |
| `SERVER_PORT` | `8080` | پورت HTTP |
| `SPRING_DATASOURCE_URL` | `jdbc:h2:mem:selab;DB_CLOSE_DELAY=-1;MODE=PostgreSQL` | نشانی پایگاه داده |
| `SPRING_DATASOURCE_USERNAME` | `sa` | نام کاربری پایگاه داده |
| `SPRING_DATASOURCE_PASSWORD` | خالی | رمز پایگاه داده |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `update` | ساخت خودکار جدول‌ها |

درایور PostgreSQL روی classpath است، بنابراین در صورت نیاز می‌توان با همین
متغیرها به یک پایگاه داده جدا وصل شد؛ اما نسخه پایه همیشه با H2 اجرا می‌شود.

### ۶. تنظیمات Maven

فایل `backend/.mvn/maven.config` باعث می‌شود Maven از تنظیمات محلی
`backend/.mvn/settings.xml` استفاده کند و به مخزن Maven Central وصل شود. علت این
کار آن است که برخی mirrorهای سازمانی نسخه‌های جدید Spring Boot و Cucumber را
ندارند.

اگر سازمان شما استفاده از یک mirror خصوصی را الزامی می‌کند:

1. `backend/.mvn/maven.config` را حذف کنید.
2. `backend/.mvn/settings.xml` یا تنظیمات IDE را به آن mirror وصل کنید.
3. مطمئن شوید mirror مذکور Maven Central را proxy می‌کند.
4. یک بار `mvn -U clean` اجرا کنید تا خطاهای کش‌شده پاک شوند.

در IntelliJ IDEA پس از تغییر تنظیمات، گزینه **Reload All Maven Projects** را
اجرا کنید. اگر خطای قبلی در کش مانده بود، یک بار از داخل `backend/` دستور
`.\mvnw.cmd -U clean` (ویندوز) یا `./mvnw -U clean` (مک/لینوکس) را اجرا کنید.

### ۷. اجرای تست‌ها

تست‌های پایه و رگرسیون:

```
# ویندوز
.\mvnw.cmd test

# مک یا لینوکس
./mvnw test
```

مجموعه‌های آزمایشی، هر بار فقط یکی:

```
# ویندوز
.\mvnw.cmd -Ptdd test
.\mvnw.cmd -Pcoverage test
.\mvnw.cmd -Pbdd test

# مک یا لینوکس
./mvnw -Ptdd test
./mvnw -Pcoverage test
./mvnw -Pbdd test
```

### ۸. یک سناریوی آزمایشی کوتاه

1. با یک کاربر استاد وارد شوید، یک درس بسازید و آن را منتشر کنید.
2. یک تکلیف بسازید و آن را منتشر کنید.
3. کاربر را به یک دانشجو تغییر دهید و در همان درس ثبت‌نام کنید.
4. پاسخ متنی یا نشانی اینترنتی تکلیف را ارسال کنید.
5. دوباره با استاد وارد شوید، پاسخ را ببینید و نمره و بازخورد ثبت کنید.
6. با دانشجو وارد شوید و نمره و بازخورد را در صفحه «نمرات من» ببینید.
7. صفحه «گزارش‌ها» را برای تعداد ثبت‌نام و درصد پاسخ‌گویی بررسی کنید.

## CI/CD و اجرا از imageهای منتشرشده

روی شاخهٔ `experiment/ci-cd`، فایل `.github/workflows/ci.yml` هر push و Pull Request
را بررسی می‌کند و فقط برای push دو image را در GHCR منتشر و مستقر می‌کند. شرح کامل
در `docs/labs/ci-cd-report.md` است.

برای اجرا از imageهای منتشرشده کد منبع لازم نیست؛ فقط Docker و دو چیز از این مخزن:

```
mkdir selab && cd selab
base=https://raw.githubusercontent.com/erfnzdeh/selab-ci-cd/experiment/ci-cd
curl -sSLO $base/docker-compose.prod.yml
curl -sSL $base/.env.example | sed '/^POSTGRES_PASSWORD=/d' > .env
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" >> .env
echo "APP_VERSION=latest" >> .env
docker compose -f docker-compose.prod.yml up -d --scale backend=1 --wait
docker compose -f docker-compose.prod.yml up -d --wait
curl http://localhost:8080/api/whoami
```

بار اول یک instance تنها بالا می‌آید تا جدول‌ها و دادهٔ نمونه را بسازد؛ سه instance
هم‌زمان روی پایگاه دادهٔ خالی با هم تداخل می‌کنند. `latest` فقط برای امتحان کردن
است؛ پایپ‌لاین همیشه شناسهٔ کامل کامیت را در `APP_VERSION` می‌گذارد.

بررسی‌های محلی همان بررسی‌های پایپ‌لاین‌اند:

```
npm ci && npm run lint && npm run test:unit
cd backend && ./mvnw checkstyle:check && ./mvnw test
```

تست سراسری (`npm run test:e2e`) و تست یکپارچگی (`./mvnw -Pintegration test`) به
سیستم روشن و PostgreSQL نیاز دارند؛ گزارش می‌گوید چطور اجرا می‌شوند.

## قواعد آزمایش‌ها

- هر آزمایش از یک نسخه پایه یکسان (تگ `baseline-v1`) و روی شاخه مستقل خودش شروع
  می‌شود.
- شاخه‌های آزمایش‌ها با هم merge نمی‌شوند.
- تست‌های رگرسیون باید بدون تغییر و سبز باقی بمانند.
- زیرساخت جداگانه (Docker، Nginx، PostgreSQL، Compose) در این نسخه پایه وجود
  ندارد و در آزمایش Docker ساخته می‌شود.
