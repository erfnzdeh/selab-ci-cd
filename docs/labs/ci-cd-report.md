<div dir="rtl">

# گزارش آزمایش ششم: CI/CD با GitHub Actions و استقرار خودکار

پوریا عرفانزاده، ۴۰۱۱۱۰۹۱۸

این گزارش کار روی شاخهٔ `experiment/ci-cd` را شرح می‌دهد که از شاخهٔ
`experiment/docker-nginx` آزمایش پنجم (کامیت `269dd08`) ساخته شده است. ترتیب بخش‌ها همان
ترتیب صورت آزمایش است. همهٔ خروجی‌ها واقعی‌اند: یا از اجراهای GitHub Actions که پیوندشان
آمده، یا از دستگاه خودم. هر جا خروجی را کوتاه کرده‌ام با `...` مشخص است.

- مخزن پروژه: <https://github.com/erfnzdeh/selab-ci-cd>
- مخزن سایت ایستا (بخش ۶): <https://github.com/erfnzdeh/selab-pages-site>

### تغییرهای کد برنامه

آزمون‌های پایه و رگرسیون دست نخورده‌اند. در خود برنامه چهار چیز عوض شده است:

- ‏`GET /api/whoami` شناسهٔ نسخه را هم برمی‌گرداند (خواستهٔ بخش ۴) و پایین صفحه همان
  نسخه دیده می‌شود.
- دانشجو می‌تواند پاسخ نمره‌نگرفتهٔ خودش را حذف کند (`DELETE /api/submissions/{id}` و دکمهٔ
  «حذف پاسخ»). صورت آزمایش یک سناریوی ایجاد، مشاهده، ویرایش و **حذف** از راه رابط کاربری
  می‌خواهد، ولی برنامه هیچ عمل حذفی نداشت. کوچک‌ترین حذفی را که به تست سراسری معنی
  می‌دهد اضافه کردم؛ رفتار قبلی چیزی عوض نشده است.
- یک متغیر بی‌استفاده در `frontend/src/views/course.js` پاک شد، چون ESLint آن را پیدا کرد.
- باگ عمدی بخش ۵ که اضافه و بعد رفع شد.

## ۱. آماده‌سازی و خط مبنا

شاخه را ساختم، از یک کلون تازه آزمون‌ها را اجرا کردم و سامانهٔ آزمایش پنجم را بالا آوردم:

</div>

```
$ sh mvnw -B test
[INFO] Tests run: 31, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
$ sh mvnw -B -Pbdd test
[INFO] Tests run: 9, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS

$ docker compose up -d --build --wait
$ docker compose ps
SERVICE   STATUS                    PORTS
backend   Up 28 seconds (healthy)   8080/tcp
backend   Up 16 seconds (healthy)   8080/tcp
backend   Up 16 seconds (healthy)   8080/tcp
db        Up 33 seconds (healthy)   5432/tcp
nginx     Up 17 seconds (healthy)   80/tcp, 0.0.0.0:8080->8080/tcp

$ for i in $(seq 30); do curl -s http://localhost:8080/api/whoami; echo; sleep 0.1; done | sort | uniq -c
  10 {"instance":"5a7ba05503ec","delayMs":0}
  10 {"instance":"6062905fdf8e","delayMs":0}
  10 {"instance":"f5de8213916b","delayMs":0}
```

<div dir="rtl">

سی درخواست دقیقاً ۱۰ به ۱۰ به ۱۰ بین سه instance پخش شد.

در آزمایش پنجم همهٔ این کارها دستی بود: یادم باشد پیش از ساخت تست‌ها را اجرا کنم، image را
روی دستگاه خودم بسازم، سیستم را بالا بیاورم، با `curl` ببینم سالم است و اگر نبود خودم
برگردم به نسخهٔ قبلی (که تگی نداشت). image هم فقط روی همان دستگاه بود. حالا بررسی کد،
تست‌ها، ساخت، انتشار با شناسهٔ کامیت، استقرار، بررسی سلامت و بازگشت خودکار انجام
می‌شوند. نوشتن تست، تصمیم برای push و رفع خطا همچنان کار آدم است.

## ۲. ادغام پیوسته

فایل: `.github/workflows/ci.yml`. روی هر push به `experiment/ci-cd` و هر Pull Request به آن
اجرا می‌شود.

### نمودار کارها

</div>

```mermaid
flowchart LR
  lint --> build
  test-backend --> build
  test-frontend --> build
  build --> push
  push --> deploy
  build -. "Pull Request stops here" .-> stop((end))
```

<div dir="rtl">

همین نمودار در یک اجرای واقعی و موفق:

![نمودار اجرای نسخهٔ ۲](images/run-graph.png)

سه کار اول به هم نیاز ندارند، پس هم‌زمان روی سه ماشین جدا اجرا می‌شوند. اگر مثلاً
`test-backend` شکست بخورد، `lint` و `test-frontend` تا آخر می‌روند (تا همهٔ خطاها در یک
اجرا دیده شوند) ولی `build` به‌خاطر `needs` رد می‌شود و چون `push` به `build` و `deploy` به
`push` وابسته است، آن دو هم رد می‌شوند. چیزی منتشر یا مستقر نمی‌شود. در Pull Request هم
image ساخته می‌شود تا خراب بودن Dockerfile معلوم شود، ولی `push` و `deploy` شرط `if` دارند
و اجرا نمی‌شوند.

### کیفیت کد

‏`lint` برای جاوا Checkstyle (قاعده‌ها در `backend/config/checkstyle.xml`) و برای فرانت‌اند
ESLint را اجرا می‌کند. Checkstyle در سه خط از فایل‌های تست دستیاران import بی‌استفاده پیدا
کرد؛ چون آن فایل‌ها نباید عوض شوند، همان یک قاعده را فقط برای همان دو فایل خاموش کردم.

برای نشان دادن کارکردش در کامیت `fca4dc6` یک import بی‌استفاده و یک مقایسه با `==`
گذاشتم. [این اجرا](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51117795237) قرمز شد:

</div>

```
[ERROR] src/main/java/ir/ac/sharif/selab/web/WhoamiController.java:[10,8] (imports) UnusedImports: Unused import - java.util.List.
[ERROR] ... You have 1 Checkstyle violation.
...
frontend/src/format.js
  32:13  error  Expected '===' and instead saw '=='  eqeqeq
✖ 1 problem (1 error, 0 warnings)

lint=failure  test-backend=success  test-frontend=success  build=skipped  push=skipped  deploy=skipped
```

<div dir="rtl">

هر دو خطا در یک اجرا دیده شدند، چون گام ESLint با `if: ${{ !cancelled() }}` حتی بعد از شکست
Checkstyle هم اجرا می‌شود. کامیت `cf86236` هر دو را درست کرد و `lint`
[سبز شد](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51118029810).

### آزمون بک‌اند

</div>

```
$ sh mvnw -B -ntp test
[INFO] Tests run: 37, Failures: 0, Errors: 0, Skipped: 0
$ sh mvnw -B -ntp -Pbdd test        →  Tests run: 9, Failures: 0
$ sh mvnw -B -ntp -Ptdd test        →  Tests run: 1, Failures: 0
$ sh mvnw -B -ntp -Pcoverage test   →  Tests run: 4, Failures: 0
$ sh mvnw -B -ntp -Pintegration test
	Database driver: PostgreSQL JDBC Driver
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0 -- in ir.ac.sharif.selab.integration.PostgresIntegrationTest
```

<div dir="rtl">

۳۷ آزمون یعنی همان ۳۱ آزمون پایه به‌علاوهٔ ۶ آزمون واحد تازه برای `whoami` و حذف پاسخ.

‏`PostgresIntegrationTest` برنامه را کامل بالا می‌آورد و با HTTP واقعی یک پاسخ را ثبت، ویرایش
و حذف می‌کند. PostgreSQL ۱۶ را بخش `services` همان کار روشن می‌کند و GitHub تا سبز شدن
`pg_isready` صبر می‌کند و بعد گام‌ها را شروع می‌کند. بعد از هر نوشتن، سطر جدول با SQL
مستقیم روی اتصالی دیگر خوانده می‌شود تا جواب از حافظهٔ Hibernate نیاید. آزمون اول هم
بررسی می‌کند پایگاه داده واقعاً PostgreSQL است، چون بدون متغیرهای محیطی برنامه بی‌صدا
سراغ H2 می‌رود.

**اشکالی که آزمون واحد نمی‌بیند.** آزمون‌های پایه روی H2 اجرا می‌شوند. اگر در متن پاسخ
نویسهٔ NUL باشد، H2 آن را می‌پذیرد ولی PostgreSQL نمی‌پذیرد. همان درخواست را به یک JAR
روی هر دو پایگاه داده فرستادم:

</div>

```
$ POST /api/assignments/2/submissions {"content":"a\u0000b"}
H2:             HTTP 200  {"id":2, ... "content":"a\u0000b", ...}
PostgreSQL 16:  HTTP 500  {"message":"خطای غیرمنتظره در سرور رخ داد"}
                ERROR: invalid byte sequence for encoding "UTF8": 0x00
```

<div dir="rtl">

این یک اشکال واقعی برنامه است: باید ۴۰۰ برگرداند. با H2 یا mock همهٔ آزمون‌ها سبز
می‌مانند، و فقط آزمونی که با PostgreSQL حرف می‌زند تفاوت را نشان می‌دهد
(`nulCharacterIsRefusedByPostgres`). خود اشکال را رفع نکردم، چون صورت آزمایش تغییر رفتار
برنامه را نمی‌خواهد.

### آزمون فرانت‌اند

دوازده آزمون واحد با Vitest روی توابع `format.js` و کامپوننت‌های `dom.js`، و یک سناریوی
Playwright در مرورگر Chrome. سناریو کل سیستم آزمایش پنجم را با `docker compose` بالا
می‌آورد (سه سرویس واقعی، بدون mock) و پاسخ «سارا احمدی» را ایجاد، مشاهده، ویرایش و حذف
می‌کند. بعد از هر تغییر صفحه از نو بارگذاری می‌شود و یک بار هم از چشم استاد دیده
می‌شود، پس چیزی که دیده می‌شود از پایگاه داده آمده است.

</div>

```
 ✓ frontend-tests/unit/format.test.js > gradeLabel > shows zero as a grade, not as "not graded"
 ✓ frontend-tests/unit/dom.test.js > el > writes text as text, so an answer with HTML in it does not run
 ... (10 more)
      Tests  12 passed (12)

NAME                    SERVICE   STATUS
selab-ci-cd-backend-1   backend   Up 21 seconds (healthy)
selab-ci-cd-db-1        db        Up 27 seconds (healthy)
selab-ci-cd-nginx-1     nginx     Up 5 seconds (healthy)

  ✓  1 submission-crud.spec.js › a student creates, sees, edits and deletes an answer (5.1s)
  1 passed (14.1s)
```

<div dir="rtl">

خروجی‌های بالا از [اجرای نسخهٔ ۲](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51117641479)
است.

## ۳. ساخت و انتشار

### ساخت با cache

کار `build` هر دو image را از همان Dockerfileهای آزمایش پنجم با Buildx می‌سازد و لایه‌ها
را در cache خود GitHub Actions نگه می‌دارد (`type=gha,mode=max`؛ یعنی لایه‌های مرحلهٔ Maven
هم، نه فقط لایه‌های image نهایی).

برای مقایسه workflow جدای `cache-benchmark.yml` را نوشتم. روی یک کامیت و یک ماشین، هر
image را یک بار با `--no-cache` و بلافاصله یک بار با cache می‌سازد و هر بار builder تازه
می‌گیرد. سه تکرار روی سه ماشین
([اجرا](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51119210140)):

</div>

| Image | تکرار | بدون cache | با cache | تغییر |
| --- | --- | --- | --- | --- |
| backend | ۱ | 30.7 s | 7.2 s | -77% |
| backend | ۲ | 32.9 s | 7.9 s | -76% |
| backend | ۳ | 38.9 s | 3.8 s | -90% |
| **backend** | **میانگین** | **34.2 s** | **6.3 s** | **-82%** |
| nginx | ۱ | 1.7 s | 5.3 s | +206% |
| nginx | ۲ | 1.8 s | 4.6 s | +155% |
| nginx | ۳ | 1.9 s | 1.8 s | -10% |
| **nginx** | **میانگین** | **1.8 s** | **3.9 s** | **+117%** |

<div dir="rtl">

برای بک‌اند هر ده گام cache‌پذیر از cache آمد و دانلود وابستگی‌های Maven و کامپایل حذف شد.
برای Nginx برعکس شد: کل ساختش کپی چند فایل ایستاست و گرفتن cache از شبکه بیشتر از خود
ساخت طول می‌کشد. پس cache همیشه سود ندارد؛ آنجا می‌ارزد که گام حذف‌شده از دانلود لایه‌اش
گران‌تر باشد. برای Nginx آن را نگه داشتم، چون دو سه ثانیه در اجرایی چنددقیقه‌ای مهم نیست.

این بهترین حالت است، چون کد عوض نشده. وقتی کد جاوا عوض شود لایهٔ وابستگی‌ها از cache می‌آید
ولی کامپایل دوباره انجام می‌شود.

### رساندن image از `build` به `push`

هر کار روی ماشین جدا اجرا می‌شود، پس image ساخته‌شده خودبه‌خود به کار بعدی نمی‌رسد. `build`
هر image را به‌صورت فایل `tar` خروجی می‌گیرد و با `upload-artifact` ذخیره می‌کند. `push` همان
فایل‌ها را می‌گیرد، جمع SHA-256 آن‌ها را با چیزی که `build` به‌عنوان خروجی اعلام کرده مقایسه
می‌کند، با `docker load` بار می‌کند، تگ `latest` را اضافه می‌کند و هر دو تگ را می‌فرستد.
در `push` هیچ ساختی نیست، پس چیزی منتشر می‌شود که از همان اجرا آمده است.

</div>

```
backend.tar: OK
nginx.tar: OK
...
f7106dc2cf5388b3ebd634ac5eb42e70156a7d96: digest: sha256:5a4c822ccd4da59537d2480e669369a7f91e811f91860600cc41af070d395bca
latest: digest: sha256:5a4c822ccd4da59537d2480e669369a7f91e811f91860600cc41af070d395bca
```

<div dir="rtl">

هر دو تگ یک digest دارند، یعنی یک image با دو نام.

در اولین اجرا GHCR بعد از رسیدن همهٔ لایه‌ها با `unknown blob` پاسخ داد و `push` قرمز شد
([تلاش اول](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51115715836/attempts/1)). اجرای
دوبارهٔ همان کار، با همان فایل‌ها، موفق بود. بعد از آن برای این حالت تکرار گذاشتم.

![صفحهٔ Packages و تگ‌ها](images/ghcr-tags.png)

### مجوزها

پیش‌فرض همهٔ کارها فقط `contents: read` است. فقط `push` مجوز `packages: write` دارد و `deploy`
مجوز `packages: read` و `deployments: read`. ورود به GHCR با `GITHUB_TOKEN` خود اجراست و هیچ
Personal Access Token ساخته نشده است.

اگر همه مجوز نوشتن داشتند، هر وابستگی npm یا Maven که در `test-frontend` یا
`test-backend` اجرا می‌شود می‌توانست با همان توکن image دستکاری‌شده را به‌جای `latest`
بگذارد. حالا کدی که از بیرون می‌آید در کارهایی اجرا می‌شود که فقط می‌توانند بخوانند، و
تنها کاری که می‌نویسد هیچ کدی از پروژه را اجرا نمی‌کند.

## ۴. استقرار خودکار

### `docker-compose.prod.yml`

این فایل هیچ `build` ندارد؛ هر دو image از GHCR می‌آیند و نسخه در `APP_VERSION` داده
می‌شود. شبکه‌های `edge` و `data`، سقف منابع و healthcheckها همان آزمایش پنجم‌اند، سه بک‌اند
دارد، دادهٔ PostgreSQL در یک volume نام‌دار است و فقط Nginx پورت باز می‌کند.

‏`/api/whoami` نسخه را هم می‌دهد. مقدارش هنگام ساخت با `ARG APP_VERSION` در image نوشته
می‌شود، پس نمی‌شود image یک کامیت را با نام کامیت دیگر معرفی کرد:

</div>

```
{"instance":"5c1eb8b6a2eb","version":"f7106dc2cf5388b3ebd634ac5eb42e70156a7d96","delayMs":0}
```

<div dir="rtl">

### کار `deploy`

ماشین GitHub در هر اجرا خالی است. پس کار `deploy` اول سیستم در حال کار را بازسازی می‌کند و
بعد به‌روزرسانی می‌کند:

1. فقط پوشهٔ `deploy/` و فایل compose را می‌گیرد (`sparse-checkout`). کد منبع روی آن ماشین
نیست.
2. آخرین نسخهٔ سالم را از خود GitHub می‌پرسد: تازه‌ترین استقرار محیط `production` که وضعیت
`success` گرفته و مال کامیت دیگری است.
3. آن نسخه را با تنظیمات عادی بالا می‌آورد و یک درس آزمایشی ثبت می‌کند.
4. اسکریپت `deploy/deploy.sh` را با نسخهٔ تازه اجرا می‌کند، در حالی که اسکریپت دیگری
قطعی را اندازه می‌گیرد.

‏`deploy.sh` به این ترتیب کار می‌کند: گرفتن image با تگ کامیت، نگه داشتن فایل compose و
تنظیمات نسخهٔ سالم در `deploy/state/healthy`، خاموش کردن هر سه بک‌اند قدیمی، روشن کردن
سه بک‌اند تازه، بررسی سلامت، و فقط بعد از موفقیت، ثبت نسخهٔ تازه به‌عنوان سالم. خاموش
کردن همه با هم عمدی است و صورت آزمایش برای اندازه‌گیری قطعی خواسته است.

دو چیز که در عمل فهمیدم:

- **سه instance روی پایگاه دادهٔ خالی با هم تداخل می‌کنند.** هر سه هم‌زمان می‌خواهند جدول‌ها
  و دادهٔ نمونه را بسازند و یکی با `relation "courses" already exists` یا
  `Key (code)=(CS101) already exists` می‌افتد و دوباره روشن می‌شود. در سه آزمایش محلی
  دو بار پیش آمد. پس در اولین استقرار یک instance تنها شروع می‌کند.
- ‏**`cancel-in-progress: false` صف نامحدود نیست.** استقرار در حال اجرا هیچ‌وقت قطع نمی‌شود،
  ولی GitHub از منتظرها فقط تازه‌ترین را نگه می‌دارد. استقرار
  [کامیت `cf86236`](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51118029810) همین‌طور لغو
  شد، چون پیش از شروعش کامیت بعدی رسید. برای استقرار مشکلی نیست، چون نسخهٔ تازه‌تر همان
  تغییر را هم دارد.

### استقرار موفق: نسخهٔ ۱ به نسخهٔ ۲

نسخهٔ ۱ کامیت `3822ba1` و نسخهٔ ۲ کامیت `f7106dc` (نمایش نسخه پایین صفحه) است.
[اجرا](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51117641479)، کوتاه‌شده:

</div>

```
Last healthy version: 3822ba1079c50a1aa70a0b9bdc4fcf0cf734ac40
[17:08:05] Empty environment: first deployment
...
  ok    course 6 (DEPLOY1797959343, just created) read back unchanged
**Deployed `3822ba1...`** in 64 s: 3 healthy instances, right version, data intact.

[17:09:08] Pulling the images of f7106dc2cf5388b3ebd634ac5eb42e70156a7d96
[17:09:11] Last healthy version: 3822ba1079c50a1aa70a0b9bdc4fcf0cf734ac40
[17:09:11] Stopping the old backend instances
[17:09:11] Starting f7106dc2cf5388b3ebd634ac5eb42e70156a7d96
    0.1 s  starting (restarts: 0)  starting (restarts: 0)  starting (restarts: 0)
...
   21.3 s  healthy (restarts: 0)  healthy (restarts: 0)  healthy (restarts: 0)
  ok    3 instances healthy after 21.3 s
  ok    /api/whoami: 200, version f7106dc..., answers per instance {'9f4491348457': 4, 'a984912a3942': 4, '5c1eb8b6a2eb': 4}
  ok    course 6 (DEPLOY1797959343, written by 3822ba1) read back unchanged
**Deployed `f7106dc...`** in 30 s: 3 healthy instances, right version, data intact. Recorded as the last healthy version.
```

<div dir="rtl">

سه خط `ok` همان smoke test هستند (`deploy/smoke.py`): مهلت ۱۲۰ ثانیه برای سالم شدن هر سه
instance، دوازده درخواست از راه Nginx که همه باید نسخهٔ تازه را بگویند، و خواندن درسی که
*نسخهٔ قبلی* نوشته بود. فقط بررسی کد ۲۰۰ کافی نبود، چون نسخهٔ قبلی هم ۲۰۰ می‌داد.

### اندازه‌گیری قطعی

‏`deploy/downtime.py` از پیش از شروع استقرار تا بعد از آن هر ۰٫۲ ثانیه یک درخواست به
`/api/whoami` می‌فرستد (۵ در ثانیه، مهلت هر درخواست ۲ ثانیه). نرخ را پایین‌تر از سقف ۱۰
درخواست در ثانیهٔ Nginx گرفتم تا پاسخ ۴۲۹ با قطعی اشتباه نشود.

| اندازه | نسخهٔ ۱ به ۲ |
| --- | --- |
| کل درخواست‌ها | ۱۹۹ در ۳۹٫۶ ثانیه |
| ناموفق | ۱۱۰ تا (۵۵٫۳٪): ۱۰۹ بار کد ۵۰۲ و ۱ بار اتصال رد شد |
| زمان استقرار | ۳۰ ثانیه |
| قطعی تخمینی | ۲۳٫۴ ثانیه (حداکثر ۲۳٫۶) |


قطعی تقریباً برابر زمانی است که سه بک‌اند تازه سالم می‌شوند (۲۱٫۳ ثانیه) به‌علاوهٔ
راه‌اندازی دوبارهٔ Nginx. درصد ناموفق به طول اندازه‌گیری بستگی دارد و مهم نیست؛ عدد مهم
طول قطعی است. در همین بازه چند پاسخ درست هم بود، از وقتی اولین بک‌اند تازه سالم شد تا
Nginx عوض شد. نسخهٔ بعدی هم عدد نزدیکی داد: ۲۳٫۲ ثانیه
([اجرا](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51118342280)).

اسکریپت (`deploy/downtime.py`) و نتیجهٔ خام (`docs/labs/data/downtime-v1-to-v2.csv`) نگه داشته شده‌اند تا در آزمایش Kubernetes با
Rolling Update مقایسه شوند.

### استقرار ناموفق و بازگشت خودکار

تست سبز نمی‌گوید تنظیمات محیط استقرار درست است. برای نشان دادنش متغیر `DB_HOST` محیط
`production` را در GitHub روی `wrong-db` گذاشتم و کامیت `d0c408f` را push کردم. کد عوض نشده
بود و همهٔ کارها تا `push` سبز شدند.
[تلاش اول](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51120431685/attempts/1):

</div>

```
[17:20:07] Pulling the images of d0c408fda5f3b805ab7602356bdf34f62390cfa1
[17:20:09] Last healthy version: b1bfc921160b135c3468b27354f8624c55c2cb1b
[17:20:09] Stopping the old backend instances
[17:20:09] Starting d0c408fda5f3b805ab7602356bdf34f62390cfa1
    0.0 s  starting (restarts: 0)  starting (restarts: 0)  starting (restarts: 0)
...
  121.5 s  starting (restarts: 10)  starting (restarts: 10)  starting (restarts: 10)
  FAIL  not every instance was healthy within 120.0 s
[17:22:12] FAILED: d0c408f... did not pass the checks. Cause, from the backend log:
      6 Caused by: org.postgresql.util.PSQLException: The connection attempt failed.
      6 Caused by: java.net.UnknownHostException: wrong-db
**Deployment of `d0c408f...` failed** the health or smoke check.
[17:22:13] ROLLBACK: going back to b1bfc921160b135c3468b27354f8624c55c2cb1b with its own settings, without a build
...
   21.3 s  healthy (restarts: 0)  healthy (restarts: 0)  healthy (restarts: 0)
  ok    3 instances healthy after 21.3 s
  ok    /api/whoami: 200, version b1bfc92..., answers per instance {'838b3c933098': 5, 'a0737c4cca2f': 4, '19128cd5b54b': 3}
  ok    course 6 (DEPLOY1797960001, written by b1bfc92) read back unchanged
**Rollback: succeeded.** `b1bfc92...` answers again and the data is intact. The deployment is still marked as failed.
```

<div dir="rtl">

![اجرای ناموفق: همه سبز، deploy قرمز](images/run-rollback.png)

- **علت:** بک‌اندها نام `wrong-db` را پیدا نمی‌کردند، می‌افتادند و Docker هر بار دوباره
  روشنشان می‌کرد (ده بار). هیچ‌کدام در ۱۲۰ ثانیه سالم نشد.
- **بازگشت:** همان image قبلی با تنظیمات ذخیره‌شدهٔ خودش بالا آمد و چیزی ساخته نشد.
  اسکریپت پیش از شروع متغیرهای shell را پاک می‌کند، چون Compose آن‌ها را به فایل تنظیمات
  ترجیح می‌دهد و نشانی اشتباه به بازگشت هم می‌رسید.
- **داده:** درسی که پیش از استقرار ثبت شده بود با همان کد و عنوان خوانده شد.
- **نتیجهٔ کار:** `deploy` قرمز ماند و GitHub این استقرار را `failure` ثبت کرد، پس دفعهٔ بعد هم
  `b1bfc92` آخرین نسخهٔ سالم است.
- **قطعی:** ۱۵۴٫۴ ثانیه (۷۷۲ درخواست ناموفق از ۸۵۴). تقریباً همه‌اش صبر برای همان مهلت
  ۱۲۰ ثانیه است. مهلت کوتاه‌تر بازگشت را سریع‌تر می‌کند، ولی ممکن است نسخهٔ سالمِ کند را
  هم رد کند.

بعد متغیر `DB_HOST` را پاک کردم و همان کار `deploy` را دوباره اجرا کردم. همان imageها بدون
ساخت دوباره این بار سالم شدند ([تلاش دوم](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51120431685/attempts/2)):

</div>

```
[17:24:48] Pulling the images of d0c408f...
[17:24:48] Last healthy version: b1bfc92... (images and settings kept in deploy/state/healthy)
[17:24:48] Stopping the old backend instances
[17:24:49] Starting d0c408f...
   27.3 s  healthy (restarts: 0)  healthy (restarts: 0)  healthy (restarts: 0)
  ok    3 instances healthy after 27.3 s
  ok    /api/whoami: 200, version d0c408f..., answers per instance {'1395df6b09c8': 4, '8bac883a8617': 4, 'c4ef83b25b4a': 4}
  ok    course 6 (DEPLOY1797960282, written by b1bfc92) read back unchanged
**Deployed `d0c408f...`** in 34 s: 3 healthy instances, right version, data intact. Recorded as the last healthy version.
```

<div dir="rtl">

یعنی مشکل از تنظیمات بود، نه از image.

## ۵. باگ عمدی و خط قرمز

**باگ.** در `CourseService.create` کد درس اول مرتب می‌شود (فاصله‌ها حذف و حروف بزرگ) و بعد
بررسی می‌شود که تکراری نباشد. در کامیت [`ace3eb5`](https://github.com/erfnzdeh/selab-ci-cd/commit/ace3eb524ef7de142f14c2cdb17771c6bba007a6) بررسی را روی متن خام کاربر بردم:

</div>

```diff
         String code = request.code().trim().toUpperCase();
-        if (courses.existsByCode(code)) {
+        if (courses.existsByCode(request.code())) {
```

<div dir="rtl">

حالا اگر `CS101` باشد و کسی `cs101` بفرستد، بررسی چیزی پیدا نمی‌کند و خطا به قید یکتای
پایگاه داده می‌رسد: به‌جای ۴۰۹ با پیام «درسی با این کد قبلاً ثبت شده است» کاربر ۵۰۰
می‌گیرد. پیش از کامیت دیدم که هر ۳۷ آزمون قبلی با این باگ سبز می‌مانند. آزمون تازه
(`CourseCodeTest`) در همان کامیت است.

**قرمز** ([اجرا](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51122300882)):

</div>

```
[ERROR] CourseCodeTest.aTakenCodeIsAConflictHoweverItIsTyped -- <<< FAILURE!
Expecting actual throwable to be an instance of:
  ir.ac.sharif.selab.web.ConflictException
but was:
  org.springframework.dao.DataIntegrityViolationException: could not execute statement [Unique index or primary key violation ...]

lint=success  test-frontend=success  test-backend=failure  build=skipped  push=skipped  deploy=skipped
```

<div dir="rtl">

![اجرای قرمز با باگ عمدی](images/run-bug.png)

‏digest تگ `latest` را پیش و پس از این اجرا مستقیم از GHCR خواندم. عوض نشده است:

</div>

```
2026-12-22T17:23:55Z (before)
backend:latest sha256:d07e6a1b7cbf83ddef15c354b8cf6a01eca1454b71cad71ab1a2592a7cd29884
nginx:latest   sha256:a70a3c443b41a678306eac62d201b90bcaea84596194aa122851952fdfb47d65
2026-12-22T17:26:01Z (after)
backend:latest sha256:d07e6a1b7cbf83ddef15c354b8cf6a01eca1454b71cad71ab1a2592a7cd29884
nginx:latest   sha256:a70a3c443b41a678306eac62d201b90bcaea84596194aa122851952fdfb47d65
```

<div dir="rtl">

**سبز.** کامیت [`1416eb3`](https://github.com/erfnzdeh/selab-ci-cd/commit/1416eb3ad6da12750c47dbaee6d05e516271b106) فقط همان یک خط را برگرداند
و به آزمون دست نزد. [اجرایش](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51122764642) تا آخر سبز شد و نسخهٔ
تازه مستقر شد.

**بدون آزمون تازه چه می‌شد؟** پایپ‌لاین باگ را نمی‌گرفت. هر ۳۷ آزمون قبلی و سناریوی مرورگر
سبز می‌ماندند، image منتشر می‌شد و smoke test هم قبولش می‌کرد، چون فقط کد یکتا می‌سازد.
پایپ‌لاین فقط چیزی را می‌بیند که آزمونی برایش نوشته شده باشد. این همان چرخهٔ TDD است: اول
آزمونی که قرمز می‌شود و ثابت می‌کند باگ را می‌بیند، بعد کمترین تغییری که سبزش می‌کند. اگر
آزمون را بعد از رفع باگ می‌نوشتم، هیچ‌وقت نمی‌دیدم که واقعاً می‌تواند شکست بخورد.

### مقایسهٔ دو شکست

| | بخش ۴: تنظیمات اشتباه | بخش ۵: باگ منطقی |
| --- | --- | --- |
| علت | `DB_HOST` در محیط استقرار | شرط اشتباه در کد |
| آخرین مرحله | `deploy` (همهٔ مراحل قبل سبز) | `test-backend` |
| چه چیزی گرفتش | بررسی سلامت بعد از استقرار | آزمون واحد |
| image تازه | منتشر شد، `latest` جابه‌جا شد | ساخته نشد، `latest` ثابت ماند |
| اثر روی سرویس | ۱۵۴٫۴ ثانیه قطعی، بعد بازگشت | هیچ |
| راه رفع | درست کردن تنظیمات، همان image | کامیت تازه و image تازه |


شکست زودتر ارزان‌تر است، ولی آزمون‌ها جای بررسی بعد از استقرار را نمی‌گیرند: هیچ آزمونی
در CI از نشانی پایگاه دادهٔ production خبر ندارد.

## ۶. سایت ایستا با GitHub Pages

- مخزن: <https://github.com/erfnzdeh/selab-pages-site>
- سایت: <https://erfnzdeh.github.io/selab-pages-site/>

سایت با React و Vite ساخته شده و همین پایپ‌لاین را کوتاه توضیح می‌دهد. سه صفحه دارد
(خانه، پایپ‌لاین، استقرار و بازگشت) و دو کامپوننت قابل استفادهٔ دوباره: `StageCard` که برای
شش مرحله تکرار شده، و `Checklist` که هر فهرستی را می‌گیرد و تعداد انجام‌شده را می‌شمارد.

دو نکته برای درست کار کردن روی Pages:

- سایت پروژه زیر `/selab-pages-site/` است، نه ریشهٔ دامنه. بدون `base` در `vite.config.js`
  مرورگر فایل‌های JS و CSS را از ریشه می‌خواست و ۴۰۴ می‌گرفت.
- ‏Pages فقط فایل موجود را می‌فرستد، پس باز کردن مستقیم `/pipeline` هم ۴۰۴ می‌شد. با
  `HashRouter` مسیر بعد از `#` می‌آید و به سرور نمی‌رسد.

‏`pages.yml` با هر push به `main` اجرا می‌شود. کار `build` نصب، lint، تست واحد، ساخت و تست
سراسری را به ترتیب اجرا می‌کند و فقط اگر همه سبز باشند پوشهٔ `dist` را با
`upload-pages-artifact` می‌فرستد. کار `deploy` با `deploy-pages` در محیط `github-pages` منتشر
می‌کند و تنها کاری است که `pages: write` و `id-token: write` دارد.

تست سراسری روی خود `dist` و زیر همان مسیر Pages اجرا می‌شود، در هر سه صفحه می‌گردد،
محتوا را بررسی می‌کند و اگر یک فایل هم ۴۰۴ بگیرد شکست می‌خورد، پس `base` اشتباه پیدا
می‌شود:

</div>

```
 ✓ StageCard > shows the title, the job name and the description
 ✓ StageCard > lists the jobs it waits for
 ✓ StageCard > says so when it waits for nothing
 ✓ Checklist > counts ticked items, in Persian digits
 ✓ Checklist > unticks an item and notices when all are done
      Tests  5 passed (5)
✓ built in 129ms
  ✓  1 navigation.spec.js › a visitor goes through every page (2.1s)
  ✓  2 navigation.spec.js › a page opens from its own address, and survives a reload (310ms)
  ✓  3 navigation.spec.js › an unknown address shows the not-found page (219ms)
  3 passed (11.9s)
```

<div dir="rtl">

منبع انتشار در تنظیمات مخزن روی GitHub Actions است:

![تنظیمات Pages](images/pages-settings.png)

**تغییر خودکار.** بعد از [انتشار اول](https://github.com/erfnzdeh/selab-pages-site/actions/runs/51116503980)
در کامیت `7de2681` بخش «چرا کامیت، نه latest؟» را به صفحهٔ استقرار اضافه کردم و فقط push
کردم. [اجرای بعدی](https://github.com/erfnzdeh/selab-pages-site/actions/runs/51118857751) در کمتر از
یک دقیقه آن را روی سایت گذاشت. در انتشار اول، کار `deploy` یک بار رد شد: محیط
`github-pages` فقط به شاخهٔ پیش‌فرض اجازه می‌دهد و شاخهٔ پیش‌فرض مخزن تازه هنوز `main`
نبود. بعد از درست کردن آن، همان کار دوباره اجرا و موفق شد.

## ۷. پرسش‌های تئوری

### صحیح یا غلط

‏**۱. Continuous Delivery یعنی هر تغییر موفق بدون تأیید انسانی در production مستقر
می‌شود.** غلط. در Continuous Delivery هر تغییرِ سبز *آمادهٔ* استقرار است، ولی زدن دکمهٔ
آخر تصمیم یک انسان است. تعریف صورت پرسش مال Continuous Deployment است.

‏**۲. `GITHUB_TOKEN` خودکار ساخته می‌شود و لازم نیست دستی در Secrets ذخیره شود.** صحیح.
GitHub برای هر job یک توکن کوتاه‌عمر می‌سازد که با پایان job باطل می‌شود و دسترسی‌اش را
`permissions` همان job تعیین می‌کند. کار `push` با همین توکن منتشر می‌کند.

**۳. دو job یک workflow به‌طور پیش‌فرض به ترتیب فایل YAML اجرا می‌شوند.** غلط. بدون
`needs` هم‌زمان و روی ماشین‌های جدا اجرا می‌شوند؛ `lint`، `test-backend` و
`test-frontend` همین‌طورند.

**۴. تگ `latest` برای شناسایی دقیق نسخهٔ مستقرشده و rollback کافی است.** غلط. `latest`
با هر انتشار جابه‌جا می‌شود و نمی‌گوید الان چه چیزی اجراست یا قبلاً چه بوده. در بخش ۴
هم `latest` روی نسخه‌ای بود که استقرارش شکست خورد، پس بازگشت با آن همان نسخهٔ خراب را
می‌آورد.

**۵. در Rolling Update زنده بودن پردازش برای فرستادن ترافیک کافی است.** غلط. پردازش جاوا
چند ثانیه پیش از آماده شدن Spring و اتصال به پایگاه داده زنده است؛ در آن فاصله درخواست‌ها
خطا می‌گیرند. باید آمادگی (readiness) بررسی شود.

‏**۶. Rolling Update به‌تنهایی تضمین می‌کند هیچ درخواستی شکست نخورد.** غلط. اگر instance
قدیمی بدون graceful shutdown بسته شود درخواست‌های نیمه‌کاره‌اش قطع می‌شوند، و بدون
readiness درست، ترافیک زود به instance تازه می‌رسد. ناسازگاری دو نسخه با پایگاه داده هم
می‌ماند.

‏**۷. GitHub Pages می‌تواند APIهای سمت سرور یک برنامهٔ Next.js را اجرا کند.** غلط. Pages
فقط فایل آماده می‌فرستد و پردازش Node ندارد؛ برای همین Next.js باید با Static Export
خروجی بگیرد و API جای دیگری باشد.

‏**۸. `id-token: write` گرفتن توکن OIDC را ممکن می‌کند و اکشن رسمی Pages به secret دستی
نیاز ندارد.** صحیح. `deploy-pages` با این توکن ثابت می‌کند از کدام مخزن و workflow آمده
است. این مجوز به‌تنهایی اجازهٔ نوشتن در مخزن نمی‌دهد.

### تحلیلی

‏**۱. Rolling Update، Blue-Green و Canary**

| | Rolling Update | Blue-Green | Canary |
| --- | --- | --- | --- |
| منابع | کمی بیشتر (یک یا چند instance اضافه) | دو برابر، تا پایان جابه‌جایی | کمی بیشتر |
| زمان استقرار | متوسط، با تعداد instanceها زیاد می‌شود | جابه‌جایی آنی، ولی آماده کردن محیط دوم زمان می‌برد | طولانی، چون هر مرحله باید مدتی دیده شود |
| سرعت rollback | باید دوباره تک‌تک عوض شوند | آنی، تا وقتی محیط قبلی روشن است | سریع، چون سهم کمی برگشته می‌شود |
| ریسک نسخهٔ معیوب | به‌تدریج به همه می‌رسد مگر readiness جلویش را بگیرد | یک‌باره به همه می‌رسد | فقط درصد کمی از کاربران |


- ‏**Rolling** برای سرویس‌های بدون state با تغییرات کوچک و زیاد مناسب است، مثل همین
  بک‌اند: ارزان است، ولی مدتی دو نسخه با هم کار می‌کنند.
- ‏**Blue-Green** وقتی خوب است که قطعی یا مخلوط شدن دو نسخه قابل قبول نباشد و پول منابع
  دو برابر باشد، مثلاً سامانهٔ ثبت نمره در روزهای پایان ترم. پایگاه داده معمولاً مشترک
  می‌ماند، پس مشکل schema را حل نمی‌کند.
- ‏**Canary** برای سیستم پرکاربری است که خطایش با تست پیدا نمی‌شود، مثل تغییر الگوریتم
  جست‌وجو. به ترافیک کافی و پایش خوب نیاز دارد؛ با چند ده کاربر، یک درصد ترافیک چیزی
  را نشان نمی‌دهد.

**۲. حذف یک ستون وقتی دو نسخه هم‌زمان کار می‌کنند**

همین که نسخهٔ جدید ستون را حذف کند، instanceهای قدیمی که هنوز ترافیک می‌گیرند در هر
`SELECT` یا `INSERT` خطای `column does not exist` می‌گیرند. یعنی Rolling Update خودش
قطعی می‌سازد.

راهش پخش کردن تغییر در چند استقرار است (expand و contract):

1. ستون یا ساختار تازه *اضافه* می‌شود، اختیاری یا با مقدار پیش‌فرض؛ نسخهٔ قدیمی خبردار
نمی‌شود.
2. نسخهٔ جدید در هر دو جا می‌نویسد و دادهٔ قدیمی منتقل می‌شود.
3. نسخهٔ بعدی دیگر ستون قدیمی را نه می‌خواند و نه می‌نویسد.
4. وقتی هیچ نسخه‌ای که ستون را لازم دارد اجرا نمی‌شود و دیگر قرار نیست به آن برگردیم،
ستون حذف می‌شود.

هزینه‌اش چند استقرار به‌جای یکی، کد موقتی که در دو جا می‌نویسد و داده‌ای است که مدتی
تکراری می‌ماند.

برگرداندن image قبلی کافی نیست: image فقط کد را برمی‌گرداند. ستون حذف‌شده و داده‌اش با آن
برنمی‌گردند و کد قدیمی روی schema جدید خطا می‌دهد. پس یا تغییر باید با نسخهٔ قبلی
سازگار بماند، یا باید پشتیبان و migration برگشت داشت، که داده‌های نوشته‌شده بعد از
به‌روزرسانی را از دست می‌دهد. rollback بخش ۴ درست کار کرد چون schema دو نسخه یکی بود.

‏**۳. Pull Request که وابستگی انتشار به تست را برمی‌دارد**

خطر این است که خودِ نگهبان در همان تغییری عوض می‌شود که باید نگهبانی شود: بعد از ادغام،
کد تست‌نشده یا مخرب منتشر می‌شود، و کسی که workflow را عوض می‌کند می‌تواند با مجوز
`packages: write` هر چیزی منتشر کند یا secretها را بخواند. در همان PR هم workflow
تغییرکرده اجرا می‌شود، پس سبز بودنش چیزی را ثابت نمی‌کند.

- ‏**CODEOWNERS روی `.github/workflows/` همراه با branch protection که تأیید مالک را
  اجباری کند.** تغییر workflow بدون نگاه یک نفر مشخص ادغام نمی‌شود. محدودیت: به دقت
  همان آدم وابسته است، مدیر مخزن می‌تواند آن را دور بزند، و در تیم یک‌نفره معنی ندارد.
- ‏**Required status checks در branch protection.** ادغام فقط با سبز بودن `lint` و
  تست‌ها ممکن است، حتی اگر `needs` پاک شده باشد. محدودیت: فقط نام job را می‌شناسد؛
  jobای با همان نام که فقط `echo ok` اجرا می‌کند هم قبول می‌شود. پس مکمل بازبینی است.
- ‏**Environment با تأیید دستی یا محدود به یک شاخه.** کار `deploy` و secretهایش فقط از
  شاخهٔ مجاز در دسترس‌اند؛ در این پروژه `production` فقط `experiment/ci-cd` را
  می‌پذیرد. محدودیت: کار `push` را، که environment ندارد، پوشش نمی‌دهد و تأیید دستی
  استقرار را کند می‌کند.
- ‏**Workflow مشترک در مخزنی جدا** (reusable workflow یا ruleset سازمان) که نویسندهٔ PR
  دسترسی نوشتن به آن ندارد. محدودیت: نگهداری یک مخزن دیگر، و اجباری کردنش به سازمان
  نیاز دارد.

من دو تای اول را با هم می‌گذارم: اولی جلوی تغییر پنهان و دومی جلوی ادغام با تست قرمز
را می‌گیرد.

‏**۴. GitHub Pages در برابر کانتینر پشت Nginx**

| | GitHub Pages | کانتینر پشت Nginx |
| --- | --- | --- |
| هزینه | برای مخزن عمومی رایگان | سرور، حتی وقتی بازدید ندارد |
| نگهداری | تقریباً هیچ؛ HTTPS و CDN آماده است | به‌روزرسانی ایمیج، گواهی، پایش و ظرفیت با خودمان است |
| کنترل | هدر، cache، redirect و لاگ دسترسی در اختیار ما نیست | همه‌چیز: gzip، هدر امنیتی، محدودیت نرخ، لاگ |
| محدودیت اجرا | فقط فایل ایستا، سقف حجم و پهنای باند | هر چیزی که در کانتینر اجرا شود |


یک نمونهٔ واقعی از همین آزمایش: در کانتینر، Nginx مسیر ناشناخته را هر طور بخواهیم جواب
می‌دهد؛ در Pages نشانی `/pipeline` چهارصدوچهار می‌شد، برای همین سایت مسیرها را بعد از
`#` می‌گذارد.

اگر سایت به احراز هویت و پایگاه داده نیاز پیدا کند، فرانت‌اند ایستا را روی Pages یا یک
CDN نگه می‌دارم و یک API جدا می‌سازم، مثل بک‌اند همین پروژه پشت Nginx با PostgreSQL در
شبکهٔ داخلی. ورود را به یک سرویس OIDC می‌سپارم. رمز پایگاه داده یا کلید خصوصی هیچ‌وقت در
فرانت‌اند نمی‌آید، چون هر چه در فایل ایستا باشد عمومی است، و مجوزها در API بررسی
می‌شوند. هزینه‌اش CORS یا یک دامنهٔ مشترک، و دو استقرار جدا با نسخه‌های سازگار است. اگر
بیشتر صفحه‌ها به کاربر واردشده وابسته باشند، گذاشتن همه پشت یک Nginx ساده‌تر است، چون
کوکی و API روی یک دامنه‌اند.

## ۸. اجرا روی سیستم تمیز، خطاهای واقعی و استفاده از هوش مصنوعی

**اجرا بدون کد منبع.** فرمان‌ها در README، بخش «CI/CD و اجرا از imageهای منتشرشده» است؛
فقط Docker لازم است. هر دو بستهٔ GHCR عمومی‌اند و ورود نمی‌خواهند. روی دستگاه خودم در
پوشه‌ای خالی امتحان کردم که فقط `docker-compose.prod.yml` و `.env` داشت. اول با یک بک‌اند و
بعد با سه بک‌اند بالا آمد (`latest` هنگام شروع دانلود، کامیت `b1bfc92` بود):

</div>

```
$ docker compose -f docker-compose.prod.yml ps
SERVICE   STATUS                        IMAGE
backend   Up 2 minutes (healthy)        ghcr.io/erfnzdeh/selab-ci-cd-backend:latest
backend   Up 22 seconds (healthy)       ghcr.io/erfnzdeh/selab-ci-cd-backend:latest
backend   Up 22 seconds (healthy)       ghcr.io/erfnzdeh/selab-ci-cd-backend:latest
db        Up 2 minutes (healthy)        postgres:16-alpine
nginx     Up About a minute (healthy)   ghcr.io/erfnzdeh/selab-ci-cd-nginx:latest

$ for i in $(seq 9); do curl -s http://localhost:8080/api/whoami; echo; sleep 0.15; done | sort | uniq -c
   3 {"instance":"5090f8b8bef7","version":"b1bfc921160b135c3468b27354f8624c55c2cb1b","delayMs":0}
   3 {"instance":"9f03665da829","version":"b1bfc921160b135c3468b27354f8624c55c2cb1b","delayMs":0}
   3 {"instance":"d1063acfb6c2","version":"b1bfc921160b135c3468b27354f8624c55c2cb1b","delayMs":0}
```

<div dir="rtl">

**اجرای بررسی‌ها روی دستگاه خود:**

</div>

```
npm ci && npm run lint && npm run test:unit
(cd backend && sh mvnw checkstyle:check && sh mvnw test)

# integration, on a throwaway PostgreSQL
docker run -d --rm --name selab-it -p 5433:5432 -e POSTGRES_DB=selab_test -e POSTGRES_USER=selab -e POSTGRES_PASSWORD=x postgres:16-alpine
(cd backend && SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5433/selab_test SPRING_DATASOURCE_USERNAME=selab SPRING_DATASOURCE_PASSWORD=x sh mvnw -Pintegration test)

# end to end, on the whole system
cp .env.example .env && docker compose up -d --build --wait
npx playwright install chromium && npm run test:e2e
```

<div dir="rtl">

‏**Pull Request.** همین گزارش با یک [Pull Request](https://github.com/erfnzdeh/selab-ci-cd/pull/1) اضافه شد. در
[اجرای آن](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51123281614) چهار کار اول اجرا شدند و `push` و `deploy` رد شدند:

</div>

```
lint=success  test-backend=success  test-frontend=success  build=success  push=skipped  deploy=skipped
```

<div dir="rtl">

**خطاهای ناخواستهٔ پایپ‌لاین.** جز سه شکست عمدی (lint، تنظیمات اشتباه، باگ)، دو اجرا
خودبه‌خود قرمز شدند:

- ‏`unknown blob` از GHCR در اولین `push` (بخش ۳).
- [خطای ۴۲۹ از Maven Central](https://github.com/erfnzdeh/selab-ci-cd/actions/runs/51119791036).
  علت در workflow خودم بود: `lint` و `test-backend` یک کلید cache داشتند، `lint` زودتر تمام
  می‌شد و cache ناقصش را ذخیره می‌کرد و آزمون‌ها در هر اجرا بیشتر کتابخانه‌ها را دوباره
  دانلود می‌کردند. کامیت `d0c408f` کلیدها را جدا کرد و imageهای آزمون سراسری را هم از cache
  گرفت.

**استفاده از هوش مصنوعی.** این آزمایش را با Claude Code (مدل Claude Opus 5.6) انجام دادم.
فایل‌های workflow، اسکریپت‌های استقرار، آزمون‌ها، سایت و متن این گزارش را به درخواست من و
از روی صورت آزمایش نوشت و اجراها را دنبال کرد. خروجی‌ها از اجرای واقعی‌اند و پیوند هر
اجرا برای بررسی آمده است.

- **خوب:** پیش از اولین اجرای کار `deploy`، اسکریپت را روی دستگاه خودم با پایگاه دادهٔ خالی چند بار
  تمرین کرد و تداخل سه instance (بخش ۴) همان‌جا پیدا شد، نه در پایپ‌لاین.
- **بد:** کلید cache مشترک Maven کار خودش بود. چون اجراها سبز بودند متوجه نشد، تا وقتی
  Maven Central خطای ۴۲۹ داد.

</div>
