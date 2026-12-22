<div dir="rtl">

# گزارش آزمایش پنجم: کانتینرسازی با Docker و Reverse Proxy با Nginx

پوریا عرفانزاده، ۴۰۱۱۱۰۹۱۸

این گزارش کار روی شاخهٔ `experiment/docker-nginx` را شرح می‌دهد که مستقیم از
`main` پروژهٔ پایه (کامیت `8fadadd`) ساخته شده و با شاخهٔ هیچ آزمایش دیگری
ادغام نمی‌شود. ترتیب بخش‌ها همان ترتیب صورت آزمایش است. همهٔ خروجی‌ها خروجی
واقعی فرمان‌هایی است که روی دستگاه خودم اجرا کرده‌ام؛ هر جا خروجی بلند بوده
کوتاهش کرده‌ام و همان‌جا گفته‌ام.

محیط اجرا: macOS روی Apple Silicon (arm64)، Docker Engine 29.8.2 از طریق
OrbStack با ۱۰ هسته و حدود ۸ گیگابایت حافظه برای ماشین Docker، Compose
v5.5.0 و Java 21 روی خود دستگاه (برای اجرای بدون Docker).

قاعده‌هایی که در تمام کار رعایت کرده‌ام:

- هیچ فایلی زیر `backend/src/test/`، خود `backend/pom.xml`، `frontend/`،
  `application.yml` و فایل‌های `docs/labs` آزمایش‌های قبل تغییر نمی‌کند.
  برنامه فقط با متغیرهای محیطی پیکربندی می‌شود.
- تنها تغییر کد برنامه endpoint بخش ۵ است.
- هیچ رمزی در `Dockerfile` یا `docker-compose.yml` نیست؛ `.env` کامیت نمی‌شود
  و فقط `.env.example` در مخزن است.

پیش از هر کامیت این دو فرمان را اجرا می‌کنم؛ اولی باید خالی باشد و دومی تا
بخش ۵ هم خالی:

</div>

```
git diff --stat main -- backend/src/test backend/pom.xml backend/src/main/resources frontend docs/labs/bdd.md docs/labs/coverage.md docs/labs/design-patterns.md docs/labs/refactoring.md docs/labs/tdd.md
git diff --stat main -- backend/src/main
```

<div dir="rtl">

## ۱. اجرای پروژه بدون Docker

### آزمون‌ها

از پوشهٔ `backend` (این فایل در مخزن بیت اجرا ندارد، پس یک بار
`chmod +x mvnw` زدم و با `git config core.fileMode false` جلوی ثبت این
تغییر را گرفتم):

</div>

```
$ ./mvnw -B test
...
[INFO] Tests run: 31, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
[INFO] Total time:  3.349 s
```

<div dir="rtl">

هر ۳۱ آزمون پایه و رگرسیون سبزند (خروجی کوتاه شده است).

### اجرای برنامه و سناریوی کوتاه README

JAR را با `./mvnw -B -q -DskipTests package` ساختم (`target/selab-0.1.0.jar`،
۵۷٫۹ مگابایت) و با `java -jar target/selab-0.1.0.jar` اجرا کردم. لاگ شروع
نشان می‌دهد پایگاه داده H2 در حافظه است:

</div>

```
HikariPool-1 - Added connection conn0: url=jdbc:h2:mem:selab user=SA
	Database JDBC URL [jdbc:h2:mem:selab]
Started SelabApplication in 1.789 seconds (process running for 2.069)
```

<div dir="rtl">

هفت گام «سناریوی آزمایشی کوتاه» README را به‌جای مرورگر با `curl` روی API
انجام دادم تا خروجی دقیق داشته باشم. فرمان‌ها در اسکریپت
`scripts/api-scenario.sh` هستند که هر درخواست و پاسخش را چاپ می‌کند و نشانی
پایه را به‌عنوان ورودی می‌گیرد، پس بعداً همان را پشت Nginx هم اجرا می‌کنم.
کاربر آزمایشی با سرآیند `X-Demo-User-Id` انتخاب می‌شود (`GET /api/users`:
کاربر ۱ و ۲ استاد، ۳ تا ۶ دانشجو). خروجی واقعی، با کوتاه‌کردن دو پاسخ آخر:

</div>

```
$ scripts/api-scenario.sh http://localhost:8080
## 1. instructor (user 1) creates a course and publishes it
$ curl -s -X POST http://localhost:8080/api/courses -H 'X-Demo-User-Id: 1' -H 'Content-Type: application/json' -d '{"code":"SE404","title":"آزمایشگاه نرم‌افزار"}'
{"id":6,"code":"SE404","title":"آزمایشگاه نرم‌افزار","instructorName":"دکتر رضایی","status":"DRAFT","enrollmentCount":0,"enrolled":false}

$ curl -s -X POST http://localhost:8080/api/courses/6/publish -H 'X-Demo-User-Id: 1'
{"id":6,"code":"SE404","title":"آزمایشگاه نرم‌افزار","instructorName":"دکتر رضایی","status":"PUBLISHED","enrollmentCount":0,"enrolled":false}

## 2. instructor creates an assignment and publishes it
$ curl -s -X POST http://localhost:8080/api/courses/6/assignments -H 'X-Demo-User-Id: 1' -H 'Content-Type: application/json' -d '{"title":"تمرین داکر","description":"ساخت ایمیج","dueAt":"2027-01-01T20:29:00Z"}'
{"id":9,"courseId":6,"courseTitle":"آزمایشگاه نرم‌افزار","title":"تمرین داکر","description":"ساخت ایمیج","dueAt":"2027-01-01T20:29:00Z","status":"DRAFT","submitted":false,"submissionCount":0}

$ curl -s -X POST http://localhost:8080/api/assignments/9/publish -H 'X-Demo-User-Id: 1'
{"id":9,"courseId":6,"courseTitle":"آزمایشگاه نرم‌افزار","title":"تمرین داکر","description":"ساخت ایمیج","dueAt":"2027-01-01T20:29:00Z","status":"PUBLISHED","submitted":false,"submissionCount":0}

## 3. student (user 3) enrolls in the course
$ curl -s -X POST http://localhost:8080/api/courses/6/enrollments -H 'X-Demo-User-Id: 3'
{"id":6,"code":"SE404","title":"آزمایشگاه نرم‌افزار","instructorName":"دکتر رضایی","status":"PUBLISHED","enrollmentCount":1,"enrolled":true}

## 4. student submits a text answer
$ curl -s -X POST http://localhost:8080/api/assignments/9/submissions -H 'X-Demo-User-Id: 3' -H 'Content-Type: application/json' -d '{"content":"پاسخ متنی دانشجو"}'
{"id":7,"assignmentId":9,"assignmentTitle":"تمرین داکر","studentName":"سارا احمدی","content":"پاسخ متنی دانشجو","url":null,"submittedAt":"2026-12-15T06:49:57.683312Z","grade":null,"letter":null,"feedback":null,"reviewedAt":null}

## 5. instructor sees the answer and grades it
$ curl -s http://localhost:8080/api/assignments/9/submissions -H 'X-Demo-User-Id: 1'
[{"id":7,"assignmentId":9,"assignmentTitle":"تمرین داکر","studentName":"سارا احمدی","content":"پاسخ متنی دانشجو","url":null,"submittedAt":"2026-12-15T06:49:57.683312Z","grade":null,"letter":null,"feedback":null,"reviewedAt":null}]

$ curl -s -X PATCH http://localhost:8080/api/submissions/7/grade -H 'X-Demo-User-Id: 1' -H 'Content-Type: application/json' -d '{"grade":18,"feedback":"خوب بود"}'
{"id":7,"assignmentId":9,"assignmentTitle":"تمرین داکر","studentName":"سارا احمدی","content":"پاسخ متنی دانشجو","url":null,"submittedAt":"2026-12-15T06:49:57.683312Z","grade":18,"letter":"الف","feedback":"خوب بود","reviewedAt":"2026-12-15T06:49:57.729360Z"}

## 6. student sees the grade and feedback (My grades)
$ curl -s http://localhost:8080/api/me/submissions -H 'X-Demo-User-Id: 3'
[{"id":7,"assignmentId":9,"assignmentTitle":"تمرین داکر","studentName":"سارا احمدی","content":"پاسخ متنی دانشجو","url":null,"submittedAt":"2026-12-15T06:49:57.683312Z","grade":18,"letter":"الف","feedback":"خوب بود","reviewedAt":"2026-12-15T06:49:57.729360Z"},{"id":2, ... (two sample submissions cut)

## 7. reports: enrollments and submission rate
$ curl -s http://localhost:8080/api/reports/overview -H 'X-Demo-User-Id: 1'
[{"courseId":1,"code":"CS101", ... (three sample courses cut) ...,{"courseId":6,"code":"SE404","title":"آزمایشگاه نرم‌افزار","enrollmentCount":1,"assignments":[{"assignmentId":9,"title":"تمرین داکر","submissionCount":1,"ratePercent":100.0}]}]
```

<div dir="rtl">

هر هفت گام کار کرد: درس و تکلیف ساخته و منتشر شدند، دانشجو ثبت‌نام کرد و
پاسخ فرستاد، استاد نمرهٔ ۱۸ داد که در «نمرات من» دانشجو با حرف «الف» دیده
می‌شود، و گزارش برای درس تازه یک ثبت‌نام و ۱۰۰٪ پاسخ‌گویی نشان می‌دهد.

### فرانت‌اند چطور به بک‌اند می‌رسد

در `frontend/src/api.js` مقدار `API_BASE = '/api'` است و همهٔ درخواست‌ها با
`fetch` به نشانی نسبی `/api/...` روی **همان مبدأیی** می‌روند که صفحه از آن
آمده؛ کاربر هم فقط با سرآیند `X-Demo-User-Id` فرستاده می‌شود. در حالت ساده
Spring Boot هم صفحه (از `static/` داخل JAR) و هم API را روی پورت ۸۰۸۰ می‌دهد.
چون صفحه و API یک مبدأ دارند و فقط با پیشوند مسیر جدا می‌شوند، Nginx کافی است
`/api/` را به بک‌اند بفرستد و بقیه را از فایل‌های فرانت‌اند بدهد؛ نه CORS لازم
است و نه تغییری در کد فرانت‌اند.

### داده‌ها بعد از راه‌اندازی مجدد

درس ساخته‌شده (شناسهٔ ۶) را قبل و بعد از بستن و اجرای دوبارهٔ JAR خواندم:

</div>

```
$ curl -s localhost:8080/api/courses/6 -H "X-Demo-User-Id: 1"   # before restart
{"id":6,"code":"SE404","title":"آزمایشگاه نرم‌افزار","instructorName":"دکتر رضایی","status":"PUBLISHED","enrollmentCount":1,"enrolled":false}
# java -jar restarted
$ curl -s localhost:8080/api/courses/6 -H "X-Demo-User-Id: 1"   # after restart
{"message":"درس یافت نشد"}
HTTP 404
$ curl -s localhost:8080/api/courses -H "X-Demo-User-Id: 1"
[{"id":1,"code":"CS101",...},{"id":2,"code":"CS201",...},{"id":5,"code":"CS501",...}]   (cut)
```

<div dir="rtl">

درس و تکلیف و پاسخ و نمرهٔ تازه همه از بین رفته‌اند و فقط داده‌های نمونه
برگشته‌اند. دلیلش نشانی پیش‌فرض پایگاه داده در `application.yml` است:
`jdbc:h2:mem:selab;DB_CLOSE_DELAY=-1`. یعنی H2 **درون حافظهٔ همان فرایند JVM**
است؛ `DB_CLOSE_DELAY=-1` فقط تا وقتی JVM زنده است پایگاه را باز نگه می‌دارد و
با پایان فرایند همه‌چیز پاک می‌شود. در اجرای بعد `ddl-auto: update` جدول‌ها را
خالی می‌سازد و `DemoDataSeeder` چون جدول کاربران خالی است داده‌های نمونه را از
نو می‌سازد. همین مشکل در کانتینر بدتر است، چون هر `docker compose up` دوباره
کانتینر تازه می‌سازد؛ به همین دلیل در بخش ۳ برنامه به PostgreSQL با یک volume
نام‌دار وصل می‌شود.

## ۲. Dockerfile

زمینهٔ ساخت (build context) در هر دو Dockerfile **ریشهٔ مخزن** است، نه
`backend/`، چون `pom.xml` پوشهٔ `../frontend` را داخل `static/` در JAR کپی
می‌کند. پس ساخت این‌طور است:
`docker build -f backend/Dockerfile -t selab-backend .`

### Dockerfile تک‌مرحله‌ای

فایل `backend/Dockerfile.single` فقط برای مقایسه نگه داشته شده است:

</div>

```dockerfile
FROM eclipse-temurin:17-jdk
WORKDIR /app
COPY . .
WORKDIR /app/backend
RUN sh mvnw -B -q -DskipTests package
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "target/selab-0.1.0.jar"]
```

<div dir="rtl">

`mvnw` در مخزن بیت اجرا ندارد، پس با `sh mvnw` اجرا می‌شود. این ایمیج کل JDK،
کش Maven در `/root/.m2`، کدها و پوشهٔ `target` را با هم دارد و برنامه با کاربر
root اجرا می‌شود. اولین ساخت (هنوز بدون `.dockerignore`) ۶۱٫۷ ثانیه طول کشید
و ایمیج **۱٫۱۴ گیگابایت** شد (`1138039570` بایت با `docker image inspect`).
بعد از افزودن `.dockerignore` (پایین) دوباره ساختمش تا مقایسه با ایمیج
چندمرحله‌ای منصفانه باشد: **۱٫۰۳ گیگابایت** (`1026774016` بایت). فرق این دو
عدد بیشتر همان `backend/target` محلی است که بار اول وارد ایمیج شده بود.

### Dockerfile چندمرحله‌ای

`backend/Dockerfile`:

</div>

```dockerfile
# ---- Stage 1: build the JAR with the full JDK and Maven ----
FROM eclipse-temurin:17-jdk AS build
WORKDIR /src/backend
COPY backend/mvnw backend/pom.xml ./
COPY backend/.mvn .mvn
RUN sh mvnw -B -q dependency:go-offline
COPY backend/src src
COPY frontend ../frontend
RUN sh mvnw -B -q -DskipTests package

# ---- Stage 2: runtime with only a JRE and the JAR ----
FROM eclipse-temurin:17-jre
RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app
WORKDIR /app
COPY --from=build /src/backend/target/selab-0.1.0.jar app.jar
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=3 \
  CMD curl -fsS "http://localhost:${SERVER_PORT:-8080}/actuator/health" > /dev/null || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60.0", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/app.jar"]
```

<div dir="rtl">

(توضیح هر خط به‌صورت کامنت در خود فایل هست؛ این‌جا کامنت‌ها را برداشته‌ام.)

- **دو مرحله:** مرحلهٔ `build` با JDK کامل و Maven فقط JAR را می‌سازد. مرحلهٔ
  دوم از `eclipse-temurin:17-jre` شروع می‌شود و **فقط JAR** را از مرحلهٔ قبل
  برمی‌دارد؛ کامپایلر، Maven، کش وابستگی‌ها و کدها در ایمیج نهایی نیستند.
  نسخهٔ alpine از `17-jre` را عمداً انتخاب نکردم، چون فقط برای amd64 منتشر
  شده و روی این دستگاه (arm64) بومی اجرا نمی‌شود.
- **ترتیب دستورها برای کش:** اول فقط `pom.xml`، `mvnw` و `.mvn` کپی می‌شوند و
  `dependency:go-offline` همهٔ وابستگی‌ها را می‌گیرد. چون این سه فایل کم عوض
  می‌شوند، این لایه تا وقتی `pom.xml` ثابت است از کش می‌آید. کدها و فرانت‌اند
  بعد از آن کپی می‌شوند.
- **کاربر غیر root:** کاربر و گروه `app` با شناسهٔ ثابت ۱۰۰۰۱ ساخته می‌شوند و
  `USER 10001:10001` با عدد آمده تا Kubernetes یا هر ابزاری بتواند بدون خواندن
  `/etc/passwd` بفهمد کاربر root نیست. JAR مال root می‌ماند، پس فرایند آن را
  می‌خواند ولی نمی‌تواند عوضش کند.
- **healthcheck واقعی:** به‌جای اینکه فقط باز بودن پورت را ببینم،
  `/actuator/health` را می‌پرسم که فقط وقتی Spring کاملاً بالا آمده و
  اتصال پایگاه داده سالم است `UP` می‌دهد (`curl -f` روی هر کد غیر ۲xx خطا
  می‌دهد). `curl` در ایمیج پایه هست و چیزی نصب نکردم. `start-period=60s` به
  JVM فرصت بالا آمدن می‌دهد.
- **حافظه متناسب با محدودیت کانتینر:** JVM از Java 10 به بعد محدودیت cgroup
  را می‌شناسد؛ `-XX:MaxRAMPercentage=60.0` سقف heap را ۶۰٪ **حافظهٔ کانتینر**
  می‌گذارد. ۶۰٪ را به‌جای ۷۵٪ رایج انتخاب کردم چون با سقف ۵۱۲ مگابایت، بیرون از
  heap هم metaspace، stack نخ‌ها، code cache و بافرهای مستقیم جا می‌خواهند؛ با
  ۷۵٪ (۳۸۴ مگابایت heap) جای کمی برای این‌ها می‌ماند و ممکن است کرنل کانتینر را
  با OOM بکشد. `ExitOnOutOfMemoryError` باعث می‌شود اگر heap پر شد فرایند بمیرد
  و Docker آن را از نو بسازد، به‌جای اینکه نیمه‌جان بماند.
- **شکل exec در `ENTRYPOINT`:** `java` خودش فرایند شمارهٔ ۱ است و سیگنال
  `SIGTERM` را از `docker stop` مستقیم می‌گیرد، پس Spring آرام خاموش می‌شود.
  با شکل shell، فرایند ۱ خود `sh` بود و سیگنال به JVM نمی‌رسید.

اثبات‌ها. سقف heap با و بدون محدودیت ۵۱۲ مگابایت:

</div>

```
$ docker run --rm --memory=512m --entrypoint java selab-backend:multi -XX:MaxRAMPercentage=60.0 -XX:+PrintFlagsFinal -version | grep -E " MaxHeapSize "
   size_t MaxHeapSize                              = 322961408                                 {product} {ergonomic}
$ docker run --rm --entrypoint java selab-backend:multi -XX:MaxRAMPercentage=60.0 -XX:+PrintFlagsFinal -version | grep " MaxHeapSize "   # no limit
   size_t MaxHeapSize                              = 5037359104                                {product} {ergonomic}
```

<div dir="rtl">

با محدودیت، heap برابر ۳۲۲۹۶۱۴۰۸ بایت (۳۰۸ مگابایت، یعنی ۶۰٪ از ۵۱۲) است؛ بدون
محدودیت JVM حافظهٔ کل ماشین Docker را می‌بیند و ۴٫۷ گیگابایت برمی‌دارد.

اجرای ایمیج با همان محدودیت‌ها:

</div>

```
$ docker run -d --name selab-try --memory=512m --cpus=1 -p 8080:8080 selab-backend:multi
$ docker ps --filter name=selab-try --format "{{.Image}}  {{.Status}}"
selab-backend:multi  Up 6 seconds (healthy)
$ docker exec selab-try id
uid=10001(app) gid=10001(app) groups=10001(app)
$ docker exec selab-try ps -o user,pid,cmd -p 1
USER         PID CMD
app            1 java -XX:MaxRAMPercentage=60.0 -XX:+ExitOnOutOfMemoryError -jar /app/app.jar
$ docker inspect selab-try --format "{{json .State.Health}}"
{"Status":"healthy","FailingStreak":0,"Log":[{"Start":"2026-12-15T10:18:08.006132349+03:30","End":"2026-12-15T10:18:08.321725646+03:30","ExitCode":0,"Output":""}]}
$ docker stats --no-stream selab-try --format "{{.MemUsage}} {{.CPUPerc}}"
280.6MiB / 512MiB 0.15%
$ docker exec selab-try touch /app/app.jar
touch: setting times of '/app/app.jar': Permission denied
$ time docker stop selab-try
selab-try
docker stop selab-try  0.02s user 0.02s system 13% cpu 0.249 total
$ docker logs selab-try 2>&1 | tail -2
... HikariPool-1 - Shutdown initiated...
... HikariPool-1 - Shutdown completed.
```

<div dir="rtl">

کانتینر در حدود ۸ ثانیه `healthy` شد، فرایند ۱ همان `java` با کاربر `app` است،
فرایند نمی‌تواند JAR را عوض کند، و `docker stop` در ۰٫۲۵ ثانیه تمام شد چون
JVM خود سیگنال را گرفت و Hikari را مرتب بست (اگر سیگنال نمی‌رسید Docker ده
ثانیه صبر می‌کرد و بعد `SIGKILL` می‌فرستاد).

### `.dockerignore`

چون زمینهٔ ساخت ریشهٔ مخزن است، بدون این فایل همه‌چیز (از جمله `.git` و
`backend/target` با JAR محلی) به Docker فرستاده می‌شد. فایل `.dockerignore`
این‌ها را بیرون می‌گذارد: `.git`، `.env` و `.env.*`، هر `target`، `docs`،
`scripts`، فایل‌های `*.md`، خود Dockerfileها و فایل Compose، و فایل‌های IDE و
سیستم‌عامل. فقط `backend/` (بدون `target`) و `frontend/` می‌مانند.

برای اندازه‌گرفتن زمینه به عدد «transferring context» تکیه نکردم، چون BuildKit
فقط فایل‌های تغییرکرده را دوباره می‌فرستد و آن عدد در ساخت دوم گمراه‌کننده
است. یک Dockerfile آزمایشی موقت کل زمینه را در `/ctx` کپی می‌کند و `du` می‌گیرد
(`FROM nginx:1.29-alpine`، `COPY . /ctx`، `RUN du -sh /ctx && find /ctx -type f | wc -l`):

</div>

```
$ docker build --no-cache --progress=plain -f Dockerfile.ctx .   # without .dockerignore
#5 transferring context: 58.69MB 0.2s done
#7 0.093 56.7M	/ctx
#7 0.094 238

$ docker build --no-cache --progress=plain -f Dockerfile.ctx .   # with .dockerignore
#5 transferring context: 10.90kB done
#7 0.087 436.0K	/ctx
#7 0.088 92
```

<div dir="rtl">

زمینه از ۵۶٫۷ مگابایت و ۲۳۸ فایل به ۴۳۶ کیلوبایت و ۹۲ فایل رسید. افزون بر
سرعت، این فایل جلوی رفتن `.env` (رمزها) و تاریخچهٔ git به داخل لایه‌ها را
می‌گیرد، چون هر چیزی که با `COPY . .` وارد لایه شود حتی با `rm` بعدی هم در
لایهٔ قبلی می‌ماند.

### مقایسهٔ اندازه

هر دو ایمیج با همان `.dockerignore` و با یک فرمان اندازه گرفته شده‌اند:

</div>

```
$ docker image inspect selab-backend:single selab-backend:multi --format "{{.RepoTags}} {{.Size}}"
[selab-backend:single] 1026774016
[selab-backend:multi] 557360687

$ docker images selab-backend
IMAGE                  ID             DISK USAGE   CONTENT SIZE   EXTRA
selab-backend:multi    178d4a41afc2        557MB          160MB
selab-backend:single   6d32edc54a15       1.03GB          357MB
```

<div dir="rtl">

کاهش اندازه: (۱۰۲۶۷۷۴۰۱۶ − ۵۵۷۳۶۰۶۸۷) ÷ ۱۰۲۶۷۷۴۰۱۶ = **۴۵٫۷٪**. ستون
`CONTENT SIZE` (اندازهٔ فشرده‌ای که هنگام push و pull جابه‌جا می‌شود) از ۳۵۷ به
۱۶۰ مگابایت رسیده، یعنی ۵۵٪ کمتر. `docker history` نشان می‌دهد از ۵۵۷
مگابایت، ۵۷٫۹ مگابایت خود JAR است و بقیه ایمیج پایهٔ JRE (Ubuntu به‌همراه
Temurin)؛ برای کوچک‌تر کردن بیشتر باید با `jlink` یک runtime فقط با ماژول‌های
لازم ساخت، که این‌جا لازم ندیدم.

### آزمایش کش لایه‌ها

در یک کپی جدا از مخزن (بیرون از گیت)، اول هر دو ایمیج را ساختم تا کش گرم
باشد (هر دو ساخت در کمتر از یک ثانیه کامل از کش آمدند). بعد **فقط یک خط** در
`SelabApplication.java` را عوض کردم:

</div>

```diff
-        SpringApplication.run(SelabApplication.class, args);
+        SpringApplication.run(SelabApplication.class, args); // one changed line
```

<div dir="rtl">

و هر دو را دوباره با `--progress=plain` ساختم. ایمیج چندمرحله‌ای (خروجی کوتاه شده):

</div>

```
#9 [build 3/8] COPY backend/mvnw backend/pom.xml ./
#9 CACHED
#10 [build 4/8] COPY backend/.mvn .mvn
#10 CACHED
#11 [build 5/8] RUN sh mvnw -B -q dependency:go-offline
#11 CACHED
#12 [build 6/8] COPY backend/src src
#12 DONE 0.0s
#13 [build 7/8] COPY frontend ../frontend
#13 DONE 0.0s
#14 [build 8/8] RUN sh mvnw -B -q -DskipTests package
#14 DONE 1.9s
#15 [stage-1 2/4] RUN groupadd --system --gid 10001 app ...
#15 CACHED
#17 [stage-1 4/4] COPY --from=build /src/backend/target/selab-0.1.0.jar app.jar
#17 DONE 0.0s
real 3.355 s
```

<div dir="rtl">

ایمیج تک‌مرحله‌ای با همان تغییر:

</div>

```
#6 [2/5] WORKDIR /app
#6 CACHED
#7 [3/5] COPY . .
#7 DONE 0.1s
#8 [4/5] WORKDIR /app/backend
#8 DONE 0.0s
#9 [5/5] RUN sh mvnw -B -q -DskipTests package
#9 DONE 51.6s
real 54.874 s
```

<div dir="rtl">

| | ساخت اول (بدون کش) | بعد از تغییر یک خط |
| --- | --- | --- |
| تک‌مرحله‌ای | ۶۱٫۷ ثانیه | ۵۴٫۹ ثانیه |
| چندمرحله‌ای | ۹۷٫۵ ثانیه | ۳٫۴ ثانیه |

در Dockerfile چندمرحله‌ای لایهٔ وابستگی‌ها (`dependency:go-offline`) `CACHED`
است و فقط کامپایل و بسته‌بندی دوباره اجرا شد (۱٫۹ ثانیه). در تک‌مرحله‌ای چون
`COPY . .` همه‌چیز را یک‌جا کپی می‌کند، هر تغییری چک‌سام این لایه را عوض می‌کند و
Maven دوباره همهٔ وابستگی‌ها را از اینترنت می‌گیرد (۵۱٫۶ ثانیه). ساخت اول
چندمرحله‌ای کندتر است چون `go-offline` افزون بر وابستگی‌های برنامه، همهٔ پلاگین‌های
Maven و وابستگی‌های مخصوص آزمون را هم می‌گیرد؛ این هزینه یک بار پرداخت
می‌شود و بعد از آن هر ساخت به‌خاطر تغییر کد چند ثانیه است. نکتهٔ دیگر اینکه
کش بر اساس محتوای فایل‌هاست نه مسیر، و برای همین ساخت در یک پوشهٔ دیگر هم
کامل از کش آمد.

</div>

<div dir="rtl">

## ۳. Docker Compose با PostgreSQL

### فایل‌ها

`docker-compose.yml` در ریشهٔ مخزن دو سرویس دارد (Nginx در بخش ۴ اضافه
می‌شود):

- `db` با ایمیج `postgres:16-alpine`، داده روی volume نام‌دار `db-data`،
  فقط روی شبکهٔ `data` و **بدون `ports`**. healthcheck آن
  `pg_isready -h 127.0.0.1` است. `-h 127.0.0.1` را عمداً گذاشتم: ایمیج
  PostgreSQL بار اول برای ساختن پایگاه داده یک سرور موقت فقط روی سوکت یونیکس
  بالا می‌آورد، پس بررسی روی سوکت ممکن است پیش از بالا آمدن سرور اصلی «آماده»
  بگوید؛ بررسی روی TCP این مشکل را ندارد.
- `backend` از همان `backend/Dockerfile` بخش ۲ ساخته می‌شود (context ریشهٔ
  مخزن)، روی هر دو شبکهٔ `edge` و `data`، با سقف ۵۱۲ مگابایت حافظه و یک CPU
  (`deploy.resources.limits`) و `depends_on` با `condition: service_healthy`
  روی `db`. اتصال به پایگاه داده فقط با متغیرهای محیطی
  `SPRING_DATASOURCE_URL`، `SPRING_DATASOURCE_USERNAME` و
  `SPRING_DATASOURCE_PASSWORD` است که `application.yml` خودش می‌خواند؛
  `application.yml` دست نخورده. `MANAGEMENT_ENDPOINT_HEALTH_SHOW_DETAILS=always`
  جزئیات بخش `db` را در `/actuator/health` نشان می‌دهد؛ این کار اینجا بی‌خطر
  است چون هیچ پورتی منتشر نشده و Nginx هم `/actuator` را عبور نمی‌دهد.
- هیچ‌جا `container_name` و `name:` سطح بالا نیست تا نام پروژه از نام پوشه
  بیاید و چند نسخه یا `--scale` با هم تداخل نداشته باشند.
- شبکهٔ `data` با `internal: true` تعریف شده تا پایگاه داده راهی به بیرون
  نداشته باشد.
- رمزها در `.env` هستند که در `.gitignore` است. در فایل Compose فقط
  `${POSTGRES_PASSWORD:?...}` آمده؛ اگر `.env` نباشد Compose با پیام روشن
  متوقف می‌شود. `.env.example` با مقدارهایی که همان‌طور کار می‌کنند در مخزن است.

### بالا آمدن به ترتیب درست

</div>

```
$ cp .env.example .env
$ docker compose up -d --build
...
 Container 05-docker-nginx-db-1 Started
 Container 05-docker-nginx-db-1 Waiting
 Container 05-docker-nginx-db-1 Healthy
 Container 05-docker-nginx-backend-1 Starting
 Container 05-docker-nginx-backend-1 Started

$ docker compose ps
NAME                        IMAGE                     COMMAND                  SERVICE   CREATED          STATUS                    PORTS
05-docker-nginx-backend-1   05-docker-nginx-backend   "java -XX:MaxRAMPerc…"   backend   17 seconds ago   Up 11 seconds (healthy)   8080/tcp
05-docker-nginx-db-1        postgres:16-alpine        "docker-entrypoint.s…"   db        17 seconds ago   Up 16 seconds (healthy)   5432/tcp
```

<div dir="rtl">

بک‌اند فقط بعد از `Healthy` شدن `db` شروع شد و حدود ۸ ثانیه بعد خودش هم
healthy شد. ستون `PORTS` فقط پورت‌های داخلی را نشان می‌دهد (`8080/tcp` و
`5432/tcp` بدون `0.0.0.0:...`)، یعنی هنوز هیچ پورتی روی میزبان باز نیست؛ برای
همین آزمون‌های این بخش را با `docker compose exec` از داخل کانتینرها زدم.

### برنامه واقعاً روی PostgreSQL است

سه شاهد مستقل. اول `/actuator/health` که بخش `db` آن PostgreSQL را نشان
می‌دهد:

</div>

```
$ docker compose exec backend curl -s localhost:8080/actuator/health
{"components":{"db":{"details":{"database":"PostgreSQL","validationQuery":"isValid()"},"status":"UP"},"diskSpace":{...},"livenessState":{"status":"UP"},"ping":{"status":"UP"},"readinessState":{"status":"UP"},"ssl":{...}},"groups":["liveness","readiness"],"status":"UP"}
```

<div dir="rtl">

(دو جزء `diskSpace` و `ssl` کوتاه شده‌اند.) دوم لاگ شروع برنامه، که در بخش ۱
`jdbc:h2:mem:selab` بود:

</div>

```
$ docker compose logs backend | grep -E "HikariPool-1|Database"
HikariPool-1 - Starting...
HikariPool-1 - Added connection org.postgresql.jdbc.PgConnection@60b4d934
HikariPool-1 - Start completed.
	Database JDBC URL [jdbc:postgresql://db:5432/selab]
	Database dialect: PostgreSQLDialect
	Database version: 16.16
Started SelabApplication in 4.912 seconds (process running for 5.507)
```

<div dir="rtl">

(زمان و نام کلاس از سر خطوط لاگ برداشته شده است.) سوم جدول‌هایی که Hibernate
با `ddl-auto=update` در خود PostgreSQL ساخته:

</div>

```
$ docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"'
           List of relations
 Schema |     Name      | Type  | Owner 
--------+---------------+-------+-------
 public | announcements | table | selab
 public | app_users     | table | selab
 public | assignments   | table | selab
 public | courses       | table | selab
 public | enrollments   | table | selab
 public | submissions   | table | selab
(6 rows)
```

<div dir="rtl">

در فرمان `psql` نام کاربر و پایگاه داده از متغیرهای خود کانتینر خوانده
می‌شود (با تک‌کوتیشن، تا پوستهٔ میزبان آن‌ها را باز نکند)، پس رمز در هیچ فرمانی
نیامده است.

### ماندگاری داده: `down` در برابر `down -v`

یک درس تازه از راه API ساختم، پشته را با `down` پایین آوردم و دوباره بالا
آوردم، بعد همین کار را با `down -v` تکرار کردم:

</div>

```
$ docker compose exec backend curl -s -X POST localhost:8080/api/courses -H 'X-Demo-User-Id: 1' -H 'Content-Type: application/json' -d '{"code":"DOCK1","title":"ماندگاری داده"}'
{"id":6,"code":"DOCK1","title":"ماندگاری داده","instructorName":"دکتر رضایی","status":"DRAFT","enrollmentCount":0,"enrolled":false}
$ docker compose exec backend curl -s localhost:8080/api/courses -H 'X-Demo-User-Id: 1' | (ids and codes)
[(1, 'CS101'), (2, 'CS201'), (5, 'CS501'), (6, 'DOCK1')]

$ docker compose down
 Container 05-docker-nginx-backend-1 Removed
 Container 05-docker-nginx-db-1 Removed
 Network 05-docker-nginx_data Removed
 Network 05-docker-nginx_edge Removed
$ docker volume ls --filter name=05-docker-nginx
DRIVER    VOLUME NAME
local     05-docker-nginx_db-data
$ docker compose up -d
$ docker compose exec backend curl -s localhost:8080/api/courses -H 'X-Demo-User-Id: 1' | (ids and codes)
[(1, 'CS101'), (2, 'CS201'), (5, 'CS501'), (6, 'DOCK1')]
$ docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select id, code, title from courses order by id"'
 id | code  |       title       
----+-------+-------------------
  1 | CS101 | مبانی برنامه‌نویسی
  2 | CS201 | ساختمان داده‌ها
  3 | CS301 | پایگاه داده
  4 | CS401 | مهندسی نرم‌افزار
  5 | CS501 | هوش مصنوعی
  6 | DOCK1 | ماندگاری داده
(6 rows)

$ docker compose down -v
 ...
 Volume 05-docker-nginx_db-data Removed
$ docker volume ls --filter name=05-docker-nginx
DRIVER    VOLUME NAME
$ docker compose up -d
$ docker compose exec backend curl -s localhost:8080/api/courses -H 'X-Demo-User-Id: 1' | (ids and codes)
[(1, 'CS101'), (2, 'CS201'), (5, 'CS501')]
```

<div dir="rtl">

(خروجی `down` و `up` کوتاه شده است. در `| (ids and codes)` پاسخ JSON را با یک
خط Python به شناسه و کد درس خلاصه کرده‌ام. `GET /api/courses` برای استاد فقط
درس‌های خودش را برمی‌گرداند، برای همین درس‌های ۳ و ۴ که مال استاد دیگرند در
فهرست API نیستند ولی در `psql` هستند.)

`down` کانتینرها و شبکه‌ها را پاک کرد ولی volume ماند، و درس `DOCK1` بعد از
بالا آمدن دوباره سر جایش بود. `down -v` volume را هم پاک کرد؛ PostgreSQL از
صفر ساخته شد، Hibernate جدول‌ها را دوباره ساخت و `DemoDataSeeder` چون جدول
کاربران خالی بود داده‌های نمونه را دوباره گذاشت، پس فقط سه درس نمونهٔ استاد ۱
ماند. مقایسه با بخش ۱: آنجا با H2 در حافظه، **هر** راه‌اندازی دوباره همین
اثر `down -v` را داشت چون پایگاه داده جزئی از پروسهٔ جاوا بود. حالا داده در
پروسهٔ دیگری و روی volume است و چرخهٔ عمر آن از کانتینر بک‌اند جداست.

### دسترسی به پایگاه داده از میزبان و از شبکهٔ `edge`

</div>

```
$ docker compose port db 5432
invalid IP:0
$ nc -vz -G 3 localhost 5432
nc: connectx to localhost port 5432 (tcp) failed: Connection refused
$ docker inspect ... (ports of each container)
05-docker-nginx-backend-1: 05-docker-nginx_data 05-docker-nginx_edge  ports={}
05-docker-nginx-db-1: 05-docker-nginx_data  ports={}

$ docker run --rm --network 05-docker-nginx_edge postgres:16-alpine pg_isready -h db -p 5432 -t 3
db:5432 - no response
```

<div dir="rtl">

هیچ پورتی از `db` روی میزبان منتشر نشده (`PortBindings` خالی و
`localhost:5432` رد می‌شود). کانتینری که فقط روی شبکهٔ `edge` است (همان جایی که
Nginx در بخش ۴ می‌نشیند) نام `db` را اصلاً نمی‌شناسد، چون DNS داخلی Docker هر
شبکه فقط نام اعضای همان شبکه را برمی‌گرداند. بک‌اند که روی هر دو شبکه است
`db` را به `192.168.107.2` ترجمه می‌کند.

اما چون نتیجه را باید صادقانه گزارش کنم، با **IP** هم امتحان کردم و نتیجه
آن چیزی نبود که انتظار داشتم:

</div>

```
$ nc -vz -G 3 192.168.107.2 5432          # from the Mac itself
Connection to 192.168.107.2 port 5432 [tcp/postgresql] succeeded!
$ docker run --rm --network 05-docker-nginx_edge postgres:16-alpine pg_isready -h 192.168.107.2 -p 5432 -t 3
192.168.107.2:5432 - accepting connections
$ docker run --rm --network 05-docker-nginx_edge -e PGPASSWORD=wrong postgres:16-alpine psql -h 192.168.107.2 -U selab -d selab -tAc 'select 1'
psql: error: connection to server at "192.168.107.2", port 5432 failed: FATAL:  password authentication failed for user "selab"
```

<div dir="rtl">

دلیل را در خود ماشین Docker پیدا کردم. Docker قانون درستی برای شبکهٔ
`internal` گذاشته است:

</div>

```
-A DOCKER-INTERNAL ! -s 192.168.107.0/24 -o br-8f009ae566f5 -j DROP
-A DOCKER-INTERNAL ! -d 192.168.107.0/24 -i br-8f009ae566f5 -j DROP
```

<div dir="rtl">

یعنی روی یک Docker معمولی لینوکسی بسته‌ای که از شبکهٔ دیگری به `data` برود
دور ریخته می‌شود. ولی من Docker را با OrbStack روی macOS اجرا می‌کنم و OrbStack
برای اینکه از خود مک بشود مستقیم به IP کانتینرها وصل شد، جدول nftables
مخصوص خودش (`table inet orbstack`، با فهرست پل‌های Docker، یک flowtable روی
رابط‌های کانتینرها و یک پراکسی) دارد. اتصال از این مسیر به `db` می‌رسد و PostgreSQL مبدأ آن را
`192.168.107.1` (دروازهٔ شبکهٔ `data`) می‌بیند، نه IP کانتینر `edge`؛ یعنی
بسته اصلاً از زنجیرهٔ بالا عبور نکرده است. پس جداسازی **با نام** کامل است و
جداسازی **با IP** روی این دستگاه به‌خاطر OrbStack دور زده می‌شود. چیزی که
در هر حال جلوی دسترسی را می‌گیرد رمز پایگاه داده است (اتصال با رمز غلط بالا
رد شد). روی سرور لینوکسی که پروژه در عمل آنجا اجرا می‌شود قانون
`DOCKER-INTERNAL` کار می‌کند؛ خود میزبان لینوکسی هم البته همیشه به IP
کانتینرها دسترسی دارد، و منظور از «میزبان دسترسی ندارد» این است که هیچ پورتی
روی رابط‌های شبکهٔ میزبان باز نیست و از بیرون دستگاه راهی به پایگاه داده
نیست. آزمون از داخل کانتینر واقعی Nginx را در بخش ۴ تکرار می‌کنم.

### `docker inspect`: healthcheck، سقف منابع و کاربر

</div>

```
$ docker inspect -f '{{json .Config.Healthcheck}}' 05-docker-nginx-backend-1
{"Test":["CMD-SHELL","curl -fsS \"http://localhost:${SERVER_PORT:-8080}/actuator/health\" > /dev/null || exit 1"],"Interval":10000000000,"Timeout":3000000000,"StartPeriod":60000000000,"Retries":3}
$ docker inspect -f '{{.State.Health.Status}} {{range .State.Health.Log}}{{.ExitCode}} {{end}}' 05-docker-nginx-backend-1
healthy 0 0 0 0 0 
$ docker inspect -f '{{json .Config.Healthcheck}}' 05-docker-nginx-db-1
{"Test":["CMD-SHELL","pg_isready -h 127.0.0.1 -U \"${POSTGRES_USER}\" -d \"${POSTGRES_DB}\""],"Interval":5000000000,"Timeout":3000000000,"StartPeriod":20000000000,"Retries":10}
$ docker inspect -f 'Memory={{.HostConfig.Memory}} NanoCpus={{.HostConfig.NanoCpus}}' 05-docker-nginx-backend-1
Memory=536870912 NanoCpus=1000000000
$ docker inspect -f 'User={{.Config.User}}' 05-docker-nginx-backend-1
User=10001:10001
$ docker compose exec backend id
uid=10001(app) gid=10001(app) groups=10001(app)
$ docker compose exec backend sh -c 'grep -E "^(Uid|Gid)" /proc/1/status; tr "\0" " " < /proc/1/cmdline'
Uid:	10001	10001	10001	10001
Gid:	10001	10001	10001	10001
java -XX:MaxRAMPercentage=60.0 -XX:+ExitOnOutOfMemoryError -jar /app/app.jar 
$ docker stats --no-stream --format "{{.Name}} {{.MemUsage}} {{.CPUPerc}}"
05-docker-nginx-backend-1 276.7MiB / 512MiB 0.17%
05-docker-nginx-db-1 36.89MiB / 7.816GiB 0.03%
$ docker compose exec backend sh -c 'java -XX:MaxRAMPercentage=60.0 -XX:+PrintFlagsFinal -version | grep " MaxHeapSize"'
   size_t MaxHeapSize                              = 322961408                                 {product} {ergonomic}
```

<div dir="rtl">

۵۳۶۸۷۰۹۱۲ بایت دقیقاً ۵۱۲ مگابایت و `NanoCpus=1000000000` یعنی یک CPU؛
`docker stats` هم سقف ۵۱۲ مگابایت را نشان می‌دهد. پروسهٔ شمارهٔ ۱ خود `java`
است و با uid ۱۰۰۰۱ اجرا می‌شود، نه root. بیشینهٔ heap داخل همین کانتینر
۳۲۲۹۶۱۴۰۸ بایت (حدود ۳۰۸ مگابایت، ۶۰٪ از ۵۱۲) است، همان عدد بخش ۲.

### اثر healthcheck وقتی پایگاه داده از دست می‌رود

چون healthcheck بک‌اند `/actuator/health` را می‌پرسد که پایگاه داده را هم
بررسی می‌کند، `db` را متوقف کردم تا ببینم چه می‌شود:

</div>

```
$ docker compose stop db
after 10s: backend healthy (failing streak 1)
after 20s: backend healthy (failing streak 1)
after 30s: backend healthy (failing streak 2)
after 40s: backend unhealthy (failing streak 3)
$ docker compose exec backend curl -s -o /dev/null -w "%{http_code}\n" localhost:8080/actuator/health
503
$ docker compose exec backend curl -s localhost:8080/actuator/health/liveness
{"status":"UP"}
$ docker compose start db
after 10s: backend unhealthy, db healthy
after 20s: backend healthy, db healthy
```

<div dir="rtl">

بعد از سه شکست پشت‌سرهم (حدود ۴۰ ثانیه) بک‌اند `unhealthy` شد، در حالی که
پروسهٔ جاوا سالم است و `/actuator/health/liveness` هنوز `UP` می‌گوید؛ با
برگشتن پایگاه داده خودش دوباره healthy شد. Compose کانتینر unhealthy را
دوباره راه‌اندازی نمی‌کند، پس اینجا ضرری ندارد؛ ولی در سامانه‌ای که روی
unhealthy کانتینر را عوض می‌کند همین رفتار مشکل‌ساز است. این را در پاسخ
پرسش تحلیلی سوم بخش ۶ بیشتر توضیح می‌دهم.

</div>

<div dir="rtl">

## ۴. Nginx به‌عنوان Reverse Proxy

### فایل‌ها

- `nginx/Dockerfile` از `nginx:1.29-alpine` شروع می‌کند، `nginx.conf` خودم را
  جای پیکربندی پیش‌فرض می‌گذارد و پوشهٔ `frontend/` را داخل ایمیج کپی می‌کند.
  با کاربر `nginx` (uid ۱۰۱) اجرا می‌شود؛ برای همین به‌جای پورت ۸۰ روی ۸۰۸۰
  گوش می‌دهد و فایل pid و پوشه‌های موقتش در `/tmp` هستند.
- سرویس `nginx` در `docker-compose.yml` تنها سرویسی است که `ports` دارد
  (`${HTTP_PORT:-8080}:8080`)، فقط روی شبکهٔ `edge` است و بعد از healthy شدن
  بک‌اند شروع می‌شود.

</div>

```
$ docker compose exec nginx id
uid=101(nginx) gid=101(nginx) groups=101(nginx)
$ docker compose ps --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'
SERVICE   STATUS                    PORTS
backend   Up 23 seconds (healthy)   8080/tcp
db        Up 28 seconds (healthy)   5432/tcp
nginx     Up 12 seconds (healthy)   80/tcp, 0.0.0.0:8080->8080/tcp, [::]:8080->8080/tcp
```

<div dir="rtl">

فقط `nginx` پورتی روی میزبان دارد. `80/tcp` در ستون آخر از `EXPOSE 80` ایمیج
پایه می‌آید و منتشر نشده است.

### مسیریابی و بسته بودن `/actuator`

هر مسیر را با `curl --path-as-is` زدم (تا خود curl قسمت `..` را ساده نکند) و کد،
نوع و اندازهٔ پاسخ را چاپ کردم:

</div>

```
/                                            200 text/html 970
/src/main.js                                 200 application/javascript 3506
/assets/styles.css                           200 text/css 6028
/api/users                                   200 application/json 355
/nope.html                                   404 text/html 146
/actuator                                    404 text/html 146
/actuator/health                             404 text/html 146
/api/../actuator/health                      404 text/html 146
//actuator/health                            404 text/html 146
/api/%2e%2e/actuator/health                  404 text/html 146
/api/..%2factuator/health                    404 text/html 146
/api/users/..%2f..%2f..%2factuator%2fhealth  400 text/html 150
/api/actuator/health                         500 application/json 67
/api/..;/actuator/health                     500 application/json 67
/api/nope                                    500 application/json 67
```

<div dir="rtl">

(چند ردیف تکراری حذف شده است.) Nginx پیش از انتخاب `location` نشانی را ساده
می‌کند، پس `/api/../actuator/health` و شکل‌های کدشده‌اش هم به همان
`location /actuator` با پاسخ ۴۰۴ می‌رسند. دو مسیر `/api/actuator/health` و
`/api/..;/actuator/health` واقعاً به بک‌اند می‌روند، ولی آنجا هیچ کنترلری برایشان
نیست و وضعیت سلامت را برنمی‌گردانند. پاسخشان دقیقاً همان پاسخ `/api/nope`
است؛ اینکه کد آن ۵۰۰ است و ۴۰۴ نیست رفتار خود برنامهٔ پایه است (هندلر عمومی
خطا) و اجازهٔ تغییرش را نداریم.

سناریوی هفت‌گامی بخش ۱ را هم این بار از پشت Nginx اجرا کردم
(`scripts/api-scenario.sh http://localhost:8080`) و هر هفت گام مثل قبل کار
کرد؛ صفحه هم در مرورگر از `http://localhost:8080` باز می‌شود و فهرست درس‌ها را
نشان می‌دهد.

### هدرها: gzip، کش و امنیت

</div>

```
$ curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip' localhost:8080/
HTTP/1.1 200 OK
Content-Type: text/html
Vary: Accept-Encoding
Cache-Control: no-cache
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Encoding: gzip

$ curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip' localhost:8080/assets/styles.css
HTTP/1.1 200 OK
Content-Type: text/css
Vary: Accept-Encoding
Cache-Control: public, max-age=3600
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Encoding: gzip

$ curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip' localhost:8080/api/users
HTTP/1.1 200
Content-Type: application/json
Vary: Accept-Encoding
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Content-Encoding: gzip
```

<div dir="rtl">

(هدرهای `Server`، `Date`، `Connection`، `Transfer-Encoding`، `ETag` و
`Last-Modified` حذف شده‌اند.) دو هدر امنیتی روی پاسخ‌های خطا هم هستند. این‌ها را
جدا دیدم، چون `add_header` بدون `always` روی ۴xx و ۵xx اعمال نمی‌شود و هر
`location` که خودش `add_header` داشته باشد هدرهای سطح بالاتر را از دست می‌دهد
(برای همین در پیکربندی تکرار شده‌اند):

</div>

```
/nope.html         HTTP/1.1 404 Not Found            X-Content-Type-Options: nosniff   X-Frame-Options: DENY
/actuator/health   HTTP/1.1 404 Not Found            X-Content-Type-Options: nosniff   X-Frame-Options: DENY
/api/users         HTTP/1.1 429 Too Many Requests    X-Content-Type-Options: nosniff   X-Frame-Options: DENY
/api/users         HTTP/1.1 504 Gateway Time-out     X-Content-Type-Options: nosniff   X-Frame-Options: DENY
```

<div dir="rtl">

(هر پاسخ در یک خط خلاصه شده است. برای ۴۲۹ چهل درخواست هم‌زمان زدم و برای ۵۰۴
بک‌اند را با `docker compose stop backend` متوقف کردم؛ در همان حال `/` همچنان ۲۰۰
می‌داد چون صفحه از خود Nginx می‌آید.)

اثر gzip روی اندازهٔ پاسخ (بایت):

| مسیر | بدون gzip | با gzip |
| --- | --- | --- |
| `/` | ۹۷۰ | ۵۲۷ |
| `/assets/styles.css` | ۶۰۲۸ | ۱۶۴۴ |
| `/src/main.js` | ۳۵۰۶ | ۱۱۸۱ |
| `/api/users` | ۳۵۵ | ۱۷۴ |
| `/api/courses` | ۴۷۸ | ۲۴۹ |

پاسخ‌های کوچک‌تر از ۲۵۶ بایت فشرده نمی‌شوند (`gzip_min_length`)، چون سودی ندارد.

کش: نام فایل‌های فرانت‌اند هش ندارد (`styles.css`، نه `styles.3f2a.css`). اگر
یک سال کش می‌گذاشتم، بعد از انتشار نسخهٔ تازه مرورگرها تا یک سال فایل قدیمی را
نشان می‌دادند. پس فایل‌های استاتیک یک ساعت کش می‌شوند و `index.html` با
`no-cache` هر بار با `ETag` از سرور پرسیده می‌شود. روی پاسخ‌های API هدر کش
نگذاشتم.

### محدودیت نرخ

`limit_req_zone` با کلید `$binary_remote_addr` و نرخ `10r/s` تعریف شده و فقط در
`location /api/` با `burst=20 nodelay` و کد ۴۲۹ به کار رفته است. بار را با `hey`
ساختم (بعد از هر آزمایش ۴ ثانیه صبر کردم تا سهمیه پر شود):

</div>

```
$ hey -n 200 -c 20 http://localhost:8080/api/users
  Total:	0.2815 secs
  Requests/sec:	710.3645
  [200]	23 responses
  [429]	177 responses

$ hey -z 10s -c 3 -q 5 http://localhost:8080/api/users      # 15 r/s for 10 s
  Requests/sec:	14.9825
  [200]	118 responses
  [429]	32 responses

$ hey -z 10s -c 2 -q 4 http://localhost:8080/api/users      # 8 r/s for 10 s
  Requests/sec:	7.9928
  [200]	80 responses

$ hey -n 200 -c 20 http://localhost:8080/assets/styles.css
  Requests/sec:	7109.9313
  [200]	200 responses
```

<div dir="rtl">

(بقیهٔ خروجی `hey` حذف شده است.) لاگ دسترسی Nginx هم همین اعداد را داد: ۲۳ و
۱۷۷ در آزمایش اول، ۱۱۸ و ۳۲ در دومی. عددها با محاسبه می‌خوانند:

- ۲۰۰ درخواست در ۰٫۲۸ ثانیه: یکی مجاز، ۲۰ تا از `burst`، و در این مدت ۲ تا ۳
  سهمیهٔ تازه با نرخ ۱۰ در ثانیه؛ جمع ۲۳.
- ۱۵ در ثانیه برای ۱۰ ثانیه: حدود ۲۰ تا از `burst` و حدود ۱۰۰ تا از نرخ مجاز؛
  ۱۱۸ تا رسید و بقیه ۴۲۹ گرفتند.
- ۸ در ثانیه زیر سقف است و هیچ ۴۲۹ ندارد.
- فایل استاتیک با ۷۱۰۰ درخواست در ثانیه هم محدود نشد، چون محدودیت فقط روی
  `/api/` است.

`nodelay` را انتخاب کردم چون باز شدن یک صفحه چند درخواست API پشت‌سرهم دارد و
نمی‌خواهم کاربر عادی برای آن‌ها در صف بماند. نرخ بلندمدت در هر دو حالت ۱۰ در
ثانیه است. تفاوت دو حالت را در پرسش صحیح/غلط چهارم بخش ۶ اندازه گرفته‌ام.

### لاگ دسترسی

قالب لاگ instance مقصد (`$upstream_addr`)، کد آن، زمان پاسخ بک‌اند (`urt`) و
زمان کل (`rt`) را دارد:

</div>

```
192.168.107.1 [22/Dec/2026:16:18:25 +0000] "GET /src/main.js HTTP/1.1" 200 1193 rt=0.000 upstream=- ust=- urt=-
192.168.107.1 [22/Dec/2026:16:18:25 +0000] "GET /api/users HTTP/1.1" 200 355 rt=0.010 upstream=192.168.107.2:8080 ust=200 urt=0.010
192.168.107.1 [22/Dec/2026:16:18:25 +0000] "GET /api/courses HTTP/1.1" 200 478 rt=0.025 upstream=192.168.107.2:8080 ust=200 urt=0.025
```

<div dir="rtl">

برای فایل استاتیک `upstream=-` است، چون اصلاً به بک‌اند نرفته. نشانی کلاینت
`192.168.107.1` دروازهٔ شبکهٔ Docker است: همهٔ درخواست‌هایی که از خود دستگاه
می‌آیند با همین IP دیده می‌شوند، پس در این محیط همه یک سهمیهٔ نرخ دارند.

### Nginx به پایگاه داده راه ندارد

این همان آزمونی است که در بخش ۳ گفتم از داخل کانتینر واقعی Nginx تکرار می‌کنم:

</div>

```
$ docker compose exec nginx getent hosts backend
192.168.107.2     backend  backend
$ docker compose exec nginx getent hosts db          # no output, exit code 2
$ docker compose exec nginx nc -zv -w 3 db 5432
nc: bad address 'db'
$ docker compose exec nginx ip route
default via 192.168.107.1 dev eth0
192.168.107.0/24 dev eth0 scope link  src 192.168.107.3
$ docker compose exec nginx nc -zv -w 3 192.168.117.2 5432
192.168.117.2 (192.168.117.2:5432) open
```

<div dir="rtl">

Nginx فقط روی `edge` کارت شبکه دارد و نام `db` برایش وجود ندارد. اتصال با IP
مستقیم پایگاه داده روی دستگاه من باز است و دلیلش همان مسیریابی خود OrbStack
است که در بخش ۳ توضیح دادم. در Docker معمولی لینوکس قانون `DOCKER-INTERNAL` این
بسته را دور می‌ریزد؛ آن را روی لینوکس واقعی آزمایش نکرده‌ام.

### چرا پورت پایگاه داده را منتشر نکردیم

تنها مصرف‌کنندهٔ پایگاه داده بک‌اند است و از شبکهٔ `data` به آن می‌رسد، پس پورت
باز روی میزبان هیچ کاری برای برنامه نمی‌کند و فقط یک راه ورود اضافه می‌سازد. اگر
`ports: "5432:5432"` می‌گذاشتیم، Docker آن را روی `0.0.0.0` باز می‌کرد، یعنی هر
کسی در همان شبکه (و روی سرور، هر کسی در اینترنت) می‌توانست رمز را حدس بزند یا
از آسیب‌پذیری خود PostgreSQL استفاده کند. روی لینوکس قانون‌های Docker پیش از
قانون‌های `ufw` اعمال می‌شوند، پس فایروالی که پورت ۵۴۳۲ را بسته هم ممکن است جلوی
آن را نگیرد. مهم‌تر اینکه چنین اتصالی همهٔ کنترل‌های برنامه را دور می‌زند: نقش
استاد و دانشجو، مهلت‌ها و محدودیت نرخ در بک‌اند و Nginx هستند و کسی که مستقیم به
پایگاه داده وصل شود می‌تواند نمره‌ها را با یک `UPDATE` عوض کند. برای کار مدیریتی
`docker compose exec db psql` کافی است و پورتی لازم ندارد.

</div>

<div dir="rtl">

## ۵. مقیاس‌دهی و توزیع بار

### `GET /api/whoami`

تنها تغییر کد برنامه فایل تازهٔ
`backend/src/main/java/ir/ac/sharif/selab/web/WhoamiController.java` است. شناسهٔ
instance را از `HOSTNAME` می‌خواند که داخل کانتینر همان شناسهٔ کوتاه کانتینر است،
پس هر replica مقدار خودش را دارد. `delayMs` اختیاری و بین ۰ تا ۱۰۰۰۰ است؛ بیرون
از این بازه یا مقدار غیرعددی ۴۰۰ می‌گیرد. هر ۳۱ آزمون پایه سبز ماندند.

### سه instance و شمارش واقعی

</div>

```
$ docker compose up -d --scale backend=3
$ docker compose exec nginx getent ahosts backend | awk '{print $1}' | sort -u
192.168.107.2
192.168.107.4
192.168.107.5
$ for i in $(seq 1 60); do curl -s localhost:8080/api/whoami; echo; sleep 0.12; done | sort | uniq -c
  20 {"instance":"02928f1530d9","delayMs":0}
  20 {"instance":"3f0ec7689fc9","delayMs":0}
  20 {"instance":"ac8c6d372db0","delayMs":0}
```

<div dir="rtl">

۶۰ درخواست دقیقاً ۲۰، ۲۰، ۲۰ تقسیم شد. وقفهٔ ۰٫۱۲ ثانیه برای این است که زیر
سقف ۱۰ در ثانیه بمانم. ستون `upstream` در لاگ Nginx هم همین چرخش را نشان می‌دهد:

</div>

```
"GET /api/whoami HTTP/1.1" 200 39 rt=0.004 upstream=192.168.107.5:8080 ust=200 urt=0.004
"GET /api/whoami HTTP/1.1" 200 39 rt=0.004 upstream=192.168.107.2:8080 ust=200 urt=0.004
"GET /api/whoami HTTP/1.1" 200 39 rt=0.003 upstream=192.168.107.4:8080 ust=200 urt=0.004
```

<div dir="rtl">

Nginx را بعد از `--scale` دوباره راه‌اندازی نکردم. یک `upstream` معمولی نام
`backend` را فقط هنگام شروع ترجمه می‌کند و instanceهای تازه را نمی‌بیند؛ برای
همین در پیکربندی `server backend:8080 resolve` با `zone` و
`resolver 127.0.0.11 valid=5s` گذاشته‌ام که نام را مرتب دوباره می‌پرسد.

### مقایسهٔ round-robin و `least_conn`

سناریو: درخواست‌های مستقل با نرخ ثابت ۹ در ثانیه که حدود ۳۰ درصدشان کند
(`delayMs=3000`) و بقیه سریع‌اند. اسکریپت `scripts/lb-compare.py` این بار را
می‌سازد و با یک `seed` ثابت، هر دو الگوریتم دقیقاً یک دنباله از درخواست‌ها
می‌گیرند. برای هر الگوریتم یک کانتینر Nginx جدا با همان پیکربندی ساختم که تنها
فرقشان یک خط `least_conn;` بود.

اول با تنظیم پیش‌فرض Tomcat (۲۰۰ نخ) و ۸۰ درخواست:

</div>

```
round-robin
status: {200: 80}
  02928f1530d9: 27 requests, 5 slow
  3f0ec7689fc9: 26 requests, 8 slow
  ac8c6d372db0: 27 requests, 11 slow
fast: median 9 ms, p95 12 ms, max 14 ms
slow: median 3011 ms, p95 3014 ms, max 3052 ms
least_conn
status: {200: 80}
  02928f1530d9: 20 requests, 8 slow
  3f0ec7689fc9: 27 requests, 8 slow
  ac8c6d372db0: 33 requests, 8 slow
fast: median 9 ms, p95 11 ms, max 14 ms
slow: median 3012 ms, p95 3016 ms, max 3050 ms
```

<div dir="rtl">

round-robin تعداد کل را برابر کرد ولی درخواست‌های کند را نه (۵، ۸ و ۱۱).
`least_conn` برعکس: درخواست‌های کند دقیقاً ۸، ۸، ۸ شدند و تعداد کل نابرابر، چون
instanceای که کمتر درگیر است درخواست سریع بیشتری می‌گیرد. با این حال زمان پاسخ
هیچ فرقی نکرد: درخواست کند اینجا فقط `sleep` است و با ۲۰۰ نخ هیچ صفی درست
نمی‌شود.

برای دیدن اثر روی زمان، ظرفیت هر instance را کم کردم: فقط برای همین آزمایش و از
بیرون مخزن، با متغیر `SERVER_TOMCAT_THREADS_MAX=4`. سه دنبالهٔ متفاوت، هر کدام
۶۰ درخواست (زمان‌ها به میلی‌ثانیه):

| seed | الگوریتم | درخواست کند در هر instance | سریع، p95 | سریع، بیشینه | کند، p95 | کند، بیشینه |
| --- | --- | --- | --- | --- | --- | --- |
| ۱ | round-robin | ۵، ۶، ۹ | ۷۳۰ | ۱۰۶۰ | ۳۶۸۳ | ۴۰۲۰ |
| ۱ | `least_conn` | ۶، ۷، ۷ | ۶۸۹ | ۱۲۴۳ | ۳۰۱۹ | ۴۰۲۲ |
| ۲ | round-robin | ۳، ۵، ۳ | ۱۱ | ۱۴ | ۳۰۱۱ | ۳۰۱۲ |
| ۲ | `least_conn` | ۴، ۳، ۴ | ۱۰ | ۱۵ | ۳۰۱۴ | ۳۰۱۵ |
| ۳ | round-robin | ۳، ۳، ۶ | ۳۵۷ | ۱۰۲۲ | ۳۰۱۹ | ۳۶۹۷ |
| ۳ | `least_conn` | ۳، ۵، ۴ | ۱۱ | ۱۴ | ۳۰۱۶ | ۳۰۲۶ |

دلیل تفاوت: round-robin خبر ندارد یک instance هنوز درگیر است. در seed ۳ وقتی
چهار نخ یک instance هم‌زمان با درخواست‌های کند پر شد، درخواست سریع بعدی که نوبتش
به همان رسید تا ۱۰۲۲ میلی‌ثانیه منتظر ماند. `least_conn` اتصال‌های باز را
می‌شمارد و آن درخواست را به instance خلوت‌تر داد (بیشینه ۱۴ میلی‌ثانیه). ولی این
برتری همیشگی نیست: در seed ۲ درخواست‌های کند خودشان پخش بودند و دو الگوریتم یکی
شدند، و در seed ۱ بار آن‌قدر زیاد بود که هر سه instance پر می‌شدند و `least_conn`
فقط p95 درخواست‌های کند را بهتر کرد. نمونه‌ها کوچک‌اند و از آن‌ها فقط جهت اثر را
نتیجه می‌گیرم، نه مقدار دقیقش را.

در پیکربندی نهایی round-robin (پیش‌فرض) را نگه داشتم. درخواست‌های واقعی این برنامه
کوتاه‌اند (در لاگ‌های این گزارش بیشترشان زیر ۵۰ میلی‌ثانیه و کندترینشان، ساختن
درس، حدود ۰٫۲ ثانیه) و در این حالت دو الگوریتم فرق محسوسی ندارند. اگر endpoint کندی مثل خروجی گرفتن از گزارش اضافه می‌شد،
به `least_conn` می‌رفتم.

### state مشترک

یک درس از پشت Nginx ساختم و سه بار فهرست را خواندم. از لاگ معلوم است کدام
instance هر درخواست را جواب داده:

</div>

```
$ curl -s -X POST localhost:8080/api/courses -H 'X-Demo-User-Id: 1' ... -d '{"code":"SHARE1","title":"state مشترک"}'
{"id":7,"code":"SHARE1","title":"state مشترک","instructorName":"دکتر رضایی","status":"DRAFT","enrollmentCount":0,"enrolled":false}

"POST /api/courses HTTP/1.1" 200 144 rt=0.223 upstream=192.168.107.5:8080 ust=200 urt=0.224
"GET /api/courses HTTP/1.1" 200 793 rt=0.050 upstream=192.168.107.2:8080 ust=200 urt=0.050
"GET /api/courses HTTP/1.1" 200 793 rt=0.047 upstream=192.168.107.4:8080 ust=200 urt=0.046
"GET /api/courses HTTP/1.1" 200 793 rt=0.021 upstream=192.168.107.5:8080 ust=200 urt=0.020
```

<div dir="rtl">

instance با نشانی `107.5` درس را ساخت و دو instance دیگر بلافاصله آن را دیدند.
همین را مستقیم داخل هر کانتینر هم پرسیدم:

</div>

```
backend-1: ac8c6d372db0 [(1, 'CS101'), (2, 'CS201'), (5, 'CS501'), (6, 'SE404'), (7, 'SHARE1')]
backend-2: 02928f1530d9 [(1, 'CS101'), (2, 'CS201'), (5, 'CS501'), (6, 'SE404'), (7, 'SHARE1')]
backend-3: 3f0ec7689fc9 [(1, 'CS101'), (2, 'CS201'), (5, 'CS501'), (6, 'SE404'), (7, 'SHARE1')]
```

<div dir="rtl">

دلیلش این است که هیچ instanceای چیزی را در حافظهٔ خودش نگه نمی‌دارد: داده در
PostgreSQL مشترک است و کاربر هم در هر درخواست با هدر می‌آید، نه با session. با H2
بخش ۱ هر instance پایگاه دادهٔ خودش را داشت و درس فقط در یکی از سه پاسخ دیده
می‌شد.

یک نگرانی این بود که `DemoDataSeeder` در شروع هر instance اجرا می‌شود و بدون قفل
فقط خالی بودن جدول کاربران را می‌بیند، پس سه instance که هم‌زمان روی volume خالی
بالا بیایند شاید دادهٔ نمونه را چند بار بسازند. دو بار امتحان کردم و هر دو بار
درست بود (۶ کاربر و ۵ درس، هر سه instance سالم). ولی چیزی در کد جلوی این تداخل را
نمی‌گیرد؛ راه مطمئن این است که اول `docker compose up -d --build` با یک بک‌اند
اجرا شود و بعد `--scale backend=3`.

### متوقف کردن یک instance

`scripts/watch-instances.py` با نرخ ۸ در ثانیه درخواست ۳۰۰ میلی‌ثانیه‌ای می‌فرستد
و هر ثانیه می‌گوید کدام instance جواب داده است. وسط کار `backend-2`
(`7457abc37a61`) را متوقف کردم و سه ثانیه بعد دوباره راه انداختم:

</div>

```
$ docker stop 05-docker-nginx-backend-2      # second 4
$ docker start 05-docker-nginx-backend-2     # second 7
  2s  slowest  0.32 s  588f4d274d75=2  7457abc37a61=3  dec010ba72ce=3
  3s  slowest  0.31 s  588f4d274d75=3  7457abc37a61=2  dec010ba72ce=3
  4s  slowest  0.31 s  588f4d274d75=4  dec010ba72ce=4
  5s  slowest  0.31 s  588f4d274d75=4  dec010ba72ce=4
  ...
 20s  slowest  0.31 s  588f4d274d75=4  dec010ba72ce=4
 21s  slowest  0.33 s  588f4d274d75=4  7457abc37a61=1  dec010ba72ce=3
 22s  slowest  0.32 s  588f4d274d75=2  7457abc37a61=3  dec010ba72ce=3
status: {200: 304}
```

<div dir="rtl">

(ثانیه‌های یکسان حذف شده‌اند.) هر ۳۰۴ درخواست ۲۰۰ گرفتند. بار همان لحظه بین دو
instance باقی‌مانده تقسیم شد. لاگ Nginx نشان می‌دهد چطور:

</div>

```
"GET /api/whoami?delayMs=300 HTTP/1.1" 200 41 rt=0.303 upstream=192.168.107.4:8080, 192.168.107.5:8080 ust=502, 200 urt=0.001, 0.302
```

<div dir="rtl">

یک درخواست به instance متوقف‌شده رسید، اتصال رد شد و Nginx همان درخواست را به
instance دیگر داد (`proxy_next_upstream`)؛ کاربر فقط ۲۰۰ را دید. Nginx این کار را
برای `POST` نمی‌کند اگر درخواست به بک‌اند فرستاده شده باشد، تا چیزی دو بار ثبت
نشود.

برگشتن instance کندتر بود: ۵ ثانیه بعد از `docker start` کانتینر healthy شد ولی
حدود ۹ ثانیه بعد از آن درخواست گرفت. دلیل در لاگ بود: Nginx وقتی جاوا هنوز بالا
نیامده بود یک بار آن را امتحان کرد، رد شد و طبق `fail_timeout` پیش‌فرض ۱۰ ثانیه
کنارش گذاشت (`upstream server temporarily disabled`). نسخهٔ رایگان Nginx از
healthcheck داکر خبر ندارد و خرابی را فقط از روی درخواست‌های واقعی می‌فهمد.

یک بار هم به‌جای `docker stop` از `docker kill` استفاده کردم تا خرابی ناگهانی را
ببینم:

</div>

```
  8s  slowest  2.00 s  588f4d274d75=4  HTTP 502=1  dec010ba72ce=3
status: {200: 143, 502: 1}

"GET /api/whoami?delayMs=300 HTTP/1.1" 502 150 rt=2.000 upstream=192.168.107.4:8080, backend ust=504, 502 urt=2.000, 0.000
```

<div dir="rtl">

این بار یک درخواست از ۱۴۴ تا خطا گرفت. IP کانتینر مرده دیگر جواب نمی‌داد، پس
Nginx تا `proxy_connect_timeout` (۲ ثانیه) صبر کرد و بعد هم instance دیگری را
امتحان نکرد و ۵۰۲ داد. حدس من این است که در همان دو ثانیه فهرست سرورها با
`resolve` عوض شده و درخواست در حال اجرا فهرست قدیمی را داشته است؛ این را ثابت
نکرده‌ام. نتیجه اینکه سیستم خرابی یک instance را تحمل می‌کند، ولی در خرابی ناگهانی
ممکن است تک‌درخواستی از دست برود.

</div>

<div dir="rtl">

## ۶. پرسش‌های تئوری

### صحیح یا غلط

**۱. حذف فایل‌های موقت با `RUN rm` در لایه‌ای بعد، حجم ایمیج نهایی را کم می‌کند:
غلط.** لایه‌ها فقط روی هم اضافه می‌شوند؛ `rm` در لایهٔ بعدی فایل را پنهان می‌کند
ولی بایت‌هایش در لایهٔ قبلی می‌ماند. امتحان کردم: یک فایل ۵۰ مگابایتی ساختم و
در لایهٔ بعد پاکش کردم (B)، و یک بار هم در همان `RUN` پاکش کردم (C):

</div>

```
$ docker image inspect ... --format '{{.RepoTags}} {{.Size}}'
[nginx:1.29-alpine] 93101901
[selab5-rm:A] 193121045      # RUN head -c 50000000 /dev/urandom > /big
[selab5-rm:B] 193121513      # A + RUN rm /big
[selab5-rm:C] 93101685       # RUN head ... > /big && rm /big
```

<div dir="rtl">

B با اینکه `/big` را ندارد از A کوچک‌تر نیست. (این عدد در Docker 29 هم محتوای
فشرده و هم بازشده را می‌شمارد، برای همین ۵۰ مگابایت دو بار حساب شده است.) راه
درست پاک کردن در همان `RUN` یا ساخت چندمرحله‌ای است؛ در `backend/Dockerfile` کش
Maven در مرحلهٔ `build` جا می‌ماند.

**۲. `depends_on` با `service_healthy` تضمین می‌کند پایگاه داده تا پایان عمر
بک‌اند در دسترس بماند: غلط.** این شرط فقط ترتیب شروع را تعیین می‌کند. در بخش ۳
بعد از `docker compose stop db` بک‌اند همچنان در حال اجرا ماند و فقط unhealthy
شد. تاب آوردن در برابر قطعی بعدی کار خود برنامه است (اتصال دوبارهٔ HikariCP).

**۳. `EXPOSE` فقط مستندسازی است و به‌تنهایی پورتی روی میزبان باز نمی‌کند:
صحیح.** باز کردن پورت کار `ports:` یا `-p` است. `backend/Dockerfile` هم
`EXPOSE 8080` دارد، ولی در `docker compose ps` جلوی آن فقط `8080/tcp` بدون
`0.0.0.0` آمده است. (تنها اثر عملی‌اش این است که `docker run -P` از آن استفاده
می‌کند.)

**۴. با `burst=20` بدون `nodelay` درخواست‌های مازاد تا سقف `burst` در صف
می‌مانند و با تأخیر پردازش می‌شوند: صحیح.** همان پیکربندی را یک بار بدون
`nodelay` اجرا کردم و ۳۰ درخواست هم‌زمان زدم:

</div>

```
## burst=20 (no nodelay): hey -n 30 -c 30        ## burst=20 nodelay: hey -n 30 -c 30
  Total:	2.1585 secs                              Total:	0.0893 secs
  Slowest:	2.1582 secs                              Slowest:	0.0892 secs
  [200]	22 responses                             [200]	21 responses
  [429]	8 responses                              [429]	9 responses
```

<div dir="rtl">

(دو خروجی کنار هم گذاشته شده‌اند.) بدون `nodelay` درخواست‌های صف تقریباً هر ۱۰۰
میلی‌ثانیه یکی رد شدند و آخری حدود ۲ ثانیه منتظر ماند. در هر دو حالت فقط
درخواست‌های بیشتر از ظرفیت `burst` کد ۴۲۹ گرفتند.

### تحلیلی

**۱. اجرای غیر root**

*چه چیزی را کم می‌کند:* فرض کنید مهاجم از راه یک باگ برنامه در کانتینر بک‌اند
فرمان اجرا کند. با uid ۱۰۰۰۱ نمی‌تواند JAR (که مال root است) یا فایل‌های سیستمی
کانتینر را عوض کند یا بسته نصب کند. اگر از کانتینر فرار کند هم روی میزبان یک
کاربر بی‌امتیاز است؛ root داخل کانتینر بدون user namespace همان uid ۰ میزبان
است. در کانتینرهای ما پروسه هیچ capability فعالی ندارد:

</div>

```
$ docker compose exec backend grep -E 'Cap|NoNewPrivs|Seccomp' /proc/1/status
CapEff:	0000000000000000
CapBnd:	00000000a80425fb
NoNewPrivs:	0
Seccomp:	2
```

<div dir="rtl">

(سه خط کوتاه شده است.) *چه چیزی را اصلاً کم نمی‌کند:* هر کاری که خود برنامه
اجازه‌اش را دارد. مهاجم رمز پایگاه داده را از متغیرهای محیطی همان پروسه می‌خواند
و همهٔ نمره‌ها را عوض می‌کند. باگ خود کرنل هم سر جایش است، چون کرنل مشترک است و
کاربر عادی هم می‌تواند syscall آسیب‌پذیر را صدا بزند.

دو لایهٔ دیگر که اضافه‌شان می‌کردم:

- `cap_drop: [ALL]` همراه با `no-new-privileges`: در خروجی بالا `CapBnd` صفر
  نیست و `NoNewPrivs` صفر است، یعنی یک باینری setuid هنوز می‌تواند امتیاز
  بگیرد. این دو آن راه را می‌بندند. هزینه‌اش این است که سرویسی که واقعاً
  capability لازم دارد باید جدا تعریف شود؛ مثلاً ایمیج PostgreSQL در شروع با
  root پوشهٔ داده را `chown` می‌کند.
- `read_only: true` با `tmpfs` برای `/tmp`: مهاجم نمی‌تواند ابزار یا وب‌شل را
  روی فایل‌سیستم کانتینر بنویسد و ماندگار شود. هزینه‌اش پیدا کردن همهٔ مسیرهای
  نوشتنی برنامه است (Tomcat و Nginx هر دو در `/tmp` می‌نویسند).

seccomp هم با پروفایل پیش‌فرض Docker فعال است (`Seccomp: 2`) و syscallهای کم‌کاربرد
را می‌بندد؛ این تنها لایه از این‌هاست که سطح حملهٔ خود کرنل را کم می‌کند.

**۲. افزودن replica و گلوگاه بعدی**

گلوگاه بعدی تعداد اتصال‌های PostgreSQL است. هر بک‌اند ۱۰ اتصال باز نگه می‌دارد، پس
۳۰ replica یعنی ۳۰۰ اتصال، در حالی که سقف پایگاه داده ۱۰۰ است:

</div>

```
$ docker compose exec db sh -c 'psql ... -tA -c "show max_connections"'
100
```

<div dir="rtl">

یعنی از حدود replica یازدهم به بعد اتصال تازه رد می‌شود. برای دیدنش بدون ۳۰
کانتینر، سه بک‌اند با pool ۴۰تایی (۱۲۰ اتصال) در یک پروژهٔ جدا بالا آوردم:

</div>

```
$ docker compose logs db backend | grep -o 'FATAL: .*' | sort | uniq -c
  23 FATAL:  sorry, too many clients already
$ docker compose exec db sh -c 'psql ...'
psql: error: ... FATAL:  sorry, too many clients already
```

<div dir="rtl">

(فرمان‌ها و خروجی کوتاه شده‌اند.) دو نکته: هر سه بک‌اند همچنان `healthy` بودند، چون
هر کدام چند اتصال گرفته بود، پس healthcheck این مشکل را نشان نمی‌دهد. و خود من هم
با `psql` نتوانستم وصل شوم.

راه‌حل‌ها و هزینه‌شان: pool کوچک‌تر
(`SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=3` با ۳۰ replica می‌شود ۹۰) که در
اوج بار صف را به داخل بک‌اند می‌آورد؛ بالا بردن `max_connections` که برای هر اتصال
یک پروسه و حافظه خرج می‌کند و CPU و دیسک همان است؛ PgBouncer در حالت transaction
که صدها اتصال را روی چند ده اتصال واقعی می‌نشاند، ولی یک سرویس دیگر برای نگهداری
است و چیزهای وابسته به session پایگاه داده را محدود می‌کند؛ و read replica که فقط
خواندن را سبک می‌کند و تأخیر همگام‌سازی دارد. اگر CPU یا دیسک پایگاه داده پر باشد
هیچ تعداد replica بک‌اند کمکی نمی‌کند.

*چه چیزی scale افقی را ناامن می‌کند:* session در حافظه (درخواست بعدی به instance
دیگری می‌رود و کاربر خارج‌شده دیده می‌شود)، cache در حافظه (بعد از تغییر نمره
instanceهای دیگر مقدار قدیمی را نشان می‌دهند)، کار زمان‌بندی‌شده (۳۰ instance یعنی
۳۰ بار فرستادن همان ایمیل، مگر با قفل مشترک)، فایل روی دیسک محلی و قفل
`synchronized` که فقط داخل یک JVM کار می‌کند. در این برنامه درخواست‌ها هیچ‌کدام را
ندارند، ولی `DemoDataSeeder` از نوع سوم است: در شروع هر instance و بدون قفل اجرا
می‌شود.

**۳. healthcheck وابسته به پایگاه داده**

اگر پایگاه داده چند ثانیه قطع شود، `/actuator/health` در **همهٔ** replicaها با هم
خطا می‌دهد، در حالی که هیچ‌کدام خراب نیستند. در بخش ۳ دیدیم که حدود ۴۰ ثانیه بعد
از `stop db` بک‌اند unhealthy شد و `/liveness` هنوز `UP` بود. حالا اگر
ارکستریتور روی این نشانه عمل کند:

- **ری‌استارت:** همهٔ replicaها با هم از نو شروع می‌شوند. هر کدام چند ثانیه تا
  بالا آمدن JVM از دسترس خارج است و همه با هم pool ده‌تایی‌شان را روی پایگاه
  داده‌ای باز می‌کنند که تازه برگشته است. اگر هنوز آماده نباشد دوباره می‌افتند و
  ارکستریتور فاصلهٔ ری‌استارت‌ها را بیشتر می‌کند. قطعی چندثانیه‌ای می‌شود چند
  دقیقه، بدون اینکه ری‌استارت چیزی را درست کرده باشد.
- **خروج از ترافیک:** هیچ replica سالمی نمی‌ماند و حتی درخواستی که به پایگاه داده
  نیاز ندارد (مثل `/api/whoami`) خطا می‌گیرد.

*Liveness* می‌پرسد «آیا این پروسه گیر کرده و فقط ری‌استارت درستش می‌کند؟» و باید
فقط خود پروسه را ببیند (`/actuator/health/liveness`)، هیچ وابستگی بیرونی را نه.
*Readiness* می‌پرسد «آیا الان می‌تواند درخواست بگیرد؟» و شکستش فقط ترافیک را قطع
می‌کند، پس جای وابستگی‌هایی است که بدون آن‌ها هیچ درخواستی جواب نمی‌گیرد. ولی
چون پایگاه داده بین همهٔ replicaها مشترک است، گذاشتنش در readiness هم همه را با
هم خارج می‌کند. trade-off این است: یا کاربر سریع ۵۰۳ می‌گیرد، یا برنامه در
ترافیک می‌ماند و خودش برای هر درخواست خطای روشن می‌دهد. من پایگاه داده را در
readiness با آستانهٔ شکست بالاتر می‌گذاشتم تا قطعی چندثانیه‌ای اثری نداشته باشد.
در این پروژه healthcheck کامل ضرری ندارد، چون Compose کانتینر unhealthy را
ری‌استارت نمی‌کند و از آن فقط برای ترتیب شروع استفاده شده است.

**۴. ضعف‌های محدودیت نرخ با IP**

- **کلاینت‌های پشت یک NAT:** همهٔ دانشجویان یک خوابگاه یک IP و یک سهمیهٔ ۱۰ در
  ثانیه دارند. در آزمایش خودم هم همهٔ درخواست‌های دستگاه با `192.168.107.1` دیده
  می‌شدند. راه‌حل: کلید محدودیت شناسهٔ کاربر احرازشده باشد و سقف IP فقط یک حد
  بالای آزادتر بماند. هزینه: Nginx باید توکن را پیش از شمردن اعتبارسنجی کند
  (تأخیر روی هر درخواست)، وگرنه مهاجم با هر درخواست یک شناسهٔ تازه می‌سازد. در
  این پروژه `X-Demo-User-Id` بدون رمز است و به درد این کار نمی‌خورد.
- **چند نسخه از Nginx:** شمارنده در حافظهٔ مشترک همان Nginx است، پس N نسخه یعنی
  سقف واقعی N برابر. راه‌حل: شمارندهٔ مشترک در Redis. هزینه: یک رفت‌وبرگشت شبکه
  برای هر درخواست و وابستگی به Redis. وقتی Redis خراب شود باید انتخاب کرد: رد
  نکردن هیچ درخواستی (محدودیت از کار می‌افتد) یا رد کردن همه (Redis می‌شود نقطهٔ
  خرابی کل سایت). برای محدودیت نرخ عمومی اولی را انتخاب می‌کنم و برای صفحهٔ ورود
  دومی را. راه ارزان‌تر تقسیم سقف بر تعداد نسخه‌هاست که اگر بار نامتوازن باشد
  کاربر عادی را زودتر رد می‌کند.
- **IP واقعی پشت load balancer یا CDN:** آنجا `$binary_remote_addr` نشانی خود load
  balancer است و همه یک سهمیه می‌گیرند. اگر ساده‌لوحانه به `X-Forwarded-For`
  اعتماد کنیم، مهاجم در هر درخواست یک IP جعلی می‌نویسد و هیچ‌وقت محدود نمی‌شود.
  راه‌حل: ماژول `realip` با `set_real_ip_from` فقط برای نشانی‌های خود load balancer
  و `real_ip_recursive on`، تا آخرین نشانی غیرقابل‌اعتماد از سمت راست خوانده شود.
  هزینه: فهرست نشانی‌های CDN عوض می‌شود و باید به‌روز بماند؛ فهرست ناقص دوباره
  همه را یک کاربر می‌بیند و فهرست زیادی باز جعل را ممکن می‌کند. در پیکربندی
  فعلی Nginx اولین نقطهٔ ورود است، پس `X-Forwarded-For` ورودی را دور می‌ریزد و
  خودش `$remote_addr` را می‌نویسد.

</div>

<div dir="rtl">

## راهنمای اجرا

روی یک سیستم تمیز فقط Docker (با Compose نسخهٔ ۲ یا بالاتر) لازم است:

</div>

```
git clone https://hamgit.ir/40404-SELAB/05-docker-nginx.git
cd 05-docker-nginx
git switch experiment/docker-nginx
cp .env.example .env
docker compose up -d --build
# http://localhost:8080

docker compose up -d --scale backend=3     # three backends
docker compose down                        # keeps the data
docker compose down -v                     # deletes the data too
```

<div dir="rtl">

اگر پورت ۸۰۸۰ پر است، `HTTP_PORT` را در `.env` عوض کنید. اگر Docker Hub در دسترس
نیست، چهار ایمیج پایه (`eclipse-temurin:17-jdk`، `eclipse-temurin:17-jre`،
`postgres:16-alpine` و `nginx:1.29-alpine`) را از `docker.arvancloud.ir` بگیرید و
با `docker tag` نام اصلی را به آن‌ها بدهید. آزمون‌ها در `backend` با
`sh mvnw -B test` اجرا می‌شوند. اسکریپت‌های پوشهٔ `scripts/` به Python 3 نیاز دارند.

## استفاده از هوش مصنوعی

این آزمایش با Claude Code (شرکت Anthropic) در برنامهٔ دسکتاپ Claude و با اشتراک خودم
انجام شد؛ بخش‌های ۱ تا ۳، کد `whoami` و پیش‌نویس پیکربندی Nginx و پاسخ‌های تئوری با
مدل Claude Opus 5.5، و آزمایش و تکمیل بخش‌های ۴ تا ۶ با Claude Opus 5.6. درخواست من انجام آزمایش طبق صورت آن بود. فایل‌های Docker، Compose و
Nginx، کد `whoami`، اسکریپت‌ها، اجرای آزمایش‌ها و متن این گزارش کار این ابزار است.
همهٔ خروجی‌ها از اجرای واقعی روی دستگاه من گرفته شده‌اند.

</div>
