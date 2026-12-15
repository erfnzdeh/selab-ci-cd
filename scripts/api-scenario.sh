#!/bin/sh
# Runs the README's seven-step test scenario through the API and prints every
# request with its answer. Usage: scripts/api-scenario.sh [BASE_URL]
# Needs curl and python3 (python3 only reads the ids out of the JSON answers).
B=${1:-http://localhost:8080}
J='Content-Type: application/json'

# Print a curl command (quoting the arguments that need it), run it, print the answer.
call() {
  printf '$ curl'
  for a in "$@"; do
    case "$a" in
      *[\ \"{}]*) printf " '%s'" "$a" ;;
      *) printf ' %s' "$a" ;;
    esac
  done
  echo
  OUT=$(curl "$@")
  echo "$OUT"
  echo
}
id_of() { echo "$OUT" | python3 -c 'import sys, json; print(json.load(sys.stdin)["id"])'; }

echo "## 1. instructor (user 1) creates a course and publishes it"
call -s -X POST "$B/api/courses" -H 'X-Demo-User-Id: 1' -H "$J" \
  -d '{"code":"SE404","title":"آزمایشگاه نرم‌افزار"}'
CID=$(id_of)
call -s -X POST "$B/api/courses/$CID/publish" -H 'X-Demo-User-Id: 1'

echo "## 2. instructor creates an assignment and publishes it"
call -s -X POST "$B/api/courses/$CID/assignments" -H 'X-Demo-User-Id: 1' -H "$J" \
  -d '{"title":"تمرین داکر","description":"ساخت ایمیج","dueAt":"2027-01-01T20:29:00Z"}'
AID=$(id_of)
call -s -X POST "$B/api/assignments/$AID/publish" -H 'X-Demo-User-Id: 1'

echo "## 3. student (user 3) enrolls in the course"
call -s -X POST "$B/api/courses/$CID/enrollments" -H 'X-Demo-User-Id: 3'

echo "## 4. student submits a text answer"
call -s -X POST "$B/api/assignments/$AID/submissions" -H 'X-Demo-User-Id: 3' -H "$J" \
  -d '{"content":"پاسخ متنی دانشجو"}'
SID=$(id_of)

echo "## 5. instructor sees the answer and grades it"
call -s "$B/api/assignments/$AID/submissions" -H 'X-Demo-User-Id: 1'
call -s -X PATCH "$B/api/submissions/$SID/grade" -H 'X-Demo-User-Id: 1' -H "$J" \
  -d '{"grade":18,"feedback":"خوب بود"}'

echo "## 6. student sees the grade and feedback (My grades)"
call -s "$B/api/me/submissions" -H 'X-Demo-User-Id: 3'

echo "## 7. reports: enrollments and submission rate"
call -s "$B/api/reports/overview" -H 'X-Demo-User-Id: 1'
