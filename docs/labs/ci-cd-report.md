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

- `GET /api/whoami` شناسهٔ نسخه را هم برمی‌گرداند (خواستهٔ بخش ۴) و پایین صفحه همان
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

سه کار اول به هم نیاز ندارند، پس هم‌زمان روی سه ماشین جدا اجرا می‌شوند. اگر مثلاً
`test-backend` شکست بخورد، `lint` و `test-frontend` تا آخر می‌روند (تا همهٔ خطاها در یک
اجرا دیده شوند) ولی `build` به‌خاطر `needs` رد می‌شود و چون `push` به `build` و `deploy` به
`push` وابسته است، آن دو هم رد می‌شوند. چیزی منتشر یا مستقر نمی‌شود. در Pull Request هم
image ساخته می‌شود تا خراب بودن Dockerfile معلوم شود، ولی `push` و `deploy` شرط `if` دارند
و اجرا نمی‌شوند.

### کیفیت کد

`lint` برای جاوا Checkstyle (قاعده‌ها در `backend/config/checkstyle.xml`) و برای فرانت‌اند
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

`PostgresIntegrationTest` برنامه را کامل بالا می‌آورد و با HTTP واقعی یک پاسخ را ثبت، ویرایش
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

### مجوزها

پیش‌فرض همهٔ کارها فقط `contents: read` است. فقط `push` مجوز `packages: write` دارد و `deploy`
مجوز `packages: read` و `deployments: read`. ورود به GHCR با `GITHUB_TOKEN` خود اجراست و هیچ
Personal Access Token ساخته نشده است.

اگر همه مجوز نوشتن داشتند، هر وابستگی npm یا Maven که در `test-frontend` یا
`test-backend` اجرا می‌شود می‌توانست با همان توکن image دستکاری‌شده را به‌جای `latest`
بگذارد. حالا کدی که از بیرون می‌آید در کارهایی اجرا می‌شود که فقط می‌توانند بخوانند، و
تنها کاری که می‌نویسد هیچ کدی از پروژه را اجرا نمی‌کند.

</div>
