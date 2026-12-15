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
