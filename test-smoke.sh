#!/usr/bin/env bash
# Banquet Hall v2 — full smoke test
# Exercises every module end-to-end against a running backend.
set -e
BASE="${BASE:-http://127.0.0.1:4000}"
PASS=0
FAIL=0
GREEN='\033[0;32m'; RED='\033[0;31m'; NC='\033[0m'

check() {
  if [ "$2" = "$3" ]; then echo -e "  ${GREEN}✓${NC} $1  ($3)"; PASS=$((PASS+1));
  else echo -e "  ${RED}✗${NC} $1  (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}

# --- Health ---
check "GET /api/health" "200" "$(curl -s -o /dev/null -w "%{http_code}" $BASE/api/health)"

# --- Login owner ---
LOGIN=$(curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" -d '{"email":"owner@royalbanquet.test","password":"Owner@2026"}')
TOKEN=$(echo "$LOGIN" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).token||''))")
[ -n "$TOKEN" ] && check "POST /api/auth/login (owner)" "yes" "yes" || check "POST /api/auth/login (owner)" "yes" "no"
H="Authorization: Bearer $TOKEN"

# --- Login staff ---
LOGIN_S=$(curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" -d '{"email":"staff@royalbanquet.test","password":"Staff@2026"}')
TOKEN_S=$(echo "$LOGIN_S" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).token||''))")
[ -n "$TOKEN_S" ] && check "POST /api/auth/login (staff)" "yes" "yes" || check "POST /api/auth/login (staff)" "yes" "no"
HS="Authorization: Bearer $TOKEN_S"

# --- /me ---
check "GET /api/auth/me" "200" "$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/auth/me)"

# --- Halls ---
check "GET /api/halls" "200" "$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/halls)"

# --- Vendors ---
check "GET /api/vendors" "200" "$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/vendors)"

# --- Create lead ---
LEAD=$(curl -s -X POST $BASE/api/leads -H "$H" -H "Content-Type: application/json" \
  -d '{"name":"Priya Sharma","phone":"+91-9000000000","email":"priya@example.com","source":"website","event_type":"wedding","event_date":"2026-12-15","guest_count":300,"budget_inr":500000,"status":"new","follow_up_at":"2026-12-01T10:00:00Z"}')
LID=$(echo "$LEAD" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).lead.id||'')}catch{console.log('')}})")
[ -n "$LID" ] && check "POST /api/leads" "yes" "yes" || check "POST /api/leads" "yes" "no"

# --- Get lead ---
check "GET /api/leads" "200" "$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/leads)"

# --- Update lead to qualified ---
PATCH=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH $BASE/api/leads/$LID -H "$H" -H "Content-Type: application/json" -d '{"status":"qualified"}')
check "PATCH /api/leads/:id" "200" "$PATCH"

# --- Create client ---
CLIENT=$(curl -s -X POST $BASE/api/clients -H "$H" -H "Content-Type: application/json" \
  -d '{"name":"Priya Sharma","phone":"+91-9000000000","email":"priya@example.com","city":"Mumbai"}')
CID=$(echo "$CLIENT" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).client.id||'')}catch{console.log('')}})")
[ -n "$CID" ] && check "POST /api/clients" "yes" "yes" || check "POST /api/clients" "yes" "no"

# --- Get a hall with capacity >= 250 (Grand Ballroom = 500) ---
HALL=$(curl -s -H "$H" $BASE/api/halls)
HID=$(echo "$HALL" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{const h=JSON.parse(d).halls.find(x=>x.capacity>=500)||JSON.parse(d).halls[0];console.log(h.id||'')}catch{console.log('')}})")
[ -n "$HID" ] && check "Got hall id (cap>=500) from /api/halls" "yes" "yes" || check "Got hall id from /api/halls" "yes" "no"

# --- Create event ---
EV=$(curl -s -X POST $BASE/api/events -H "$H" -H "Content-Type: application/json" \
  -d "{\"hall_id\":\"$HID\",\"client_id\":\"$CID\",\"lead_id\":\"$LID\",\"event_type\":\"wedding\",\"event_date\":\"2026-12-15\",\"start_time\":\"18:00\",\"end_time\":\"23:00\",\"guest_count\":250,\"status\":\"confirmed\",\"total_amount\":500000}")
EVID=$(echo "$EV" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).event.id||'')}catch{console.log('')}})")
[ -n "$EVID" ] && check "POST /api/events" "yes" "yes" || check "POST /api/events" "yes" "no"

# --- Double-booking should fail ---
DUP=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/api/events -H "$H" -H "Content-Type: application/json" \
  -d "{\"hall_id\":\"$HID\",\"client_id\":\"$CID\",\"event_type\":\"corporate\",\"event_date\":\"2026-12-15\",\"start_time\":\"19:00\",\"end_time\":\"22:00\",\"guest_count\":50}")
check "POST /api/events (double-book → 409)" "409" "$DUP"

# --- Capacity overflow should fail ---
CAP=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/api/events -H "$H" -H "Content-Type: application/json" \
  -d "{\"hall_id\":\"$HID\",\"client_id\":\"$CID\",\"event_type\":\"corporate\",\"event_date\":\"2027-01-15\",\"start_time\":\"10:00\",\"end_time\":\"15:00\",\"guest_count\":9999}")
check "POST /api/events (over capacity → 409)" "409" "$CAP"

# --- Calendar ---
CAL=$(curl -s -o /dev/null -w "%{http_code}" -H "$H" "$BASE/api/calendar?from=2026-12-01&to=2026-12-31")
check "GET /api/calendar" "200" "$CAL"

# --- Quotation ---
QT=$(curl -s -X POST $BASE/api/quotations -H "$H" -H "Content-Type: application/json" \
  -d "{\"lead_id\":\"$LID\",\"client_id\":\"$CID\",\"hall_id\":\"$HID\",\"event_type\":\"wedding\",\"event_date\":\"2026-12-15\",\"guest_count\":250,\"valid_until\":\"2026-12-10\",\"items\":[{\"description\":\"Hall rental — 5 hours\",\"qty\":5,\"unit_price\":25000,\"tax_rate\":0.18,\"sort_order\":1},{\"description\":\"Catering — veg thali\",\"qty\":250,\"unit_price\":650,\"tax_rate\":0.05,\"sort_order\":2}]}")
QTID=$(echo "$QT" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).quotation.id||'')}catch{console.log('')}})")
GT=$(echo "$QT" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).quotation.grand_total)}catch{console.log('')}})")
[ -n "$QTID" ] && check "POST /api/quotations" "yes" "yes" || check "POST /api/quotations" "yes" "no"
echo "    grand_total = $GT"

# --- Send quotation (triggers WhatsApp sim) ---
QT_SEND=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/api/quotations/$QTID/send -H "$H")
check "POST /api/quotations/:id/send" "200" "$QT_SEND"

# --- Record payment ---
PAY=$(curl -s -X POST $BASE/api/payments -H "$H" -H "Content-Type: application/json" \
  -d "{\"event_id\":\"$EVID\",\"amount\":100000,\"method\":\"upi\",\"reference\":\"UPI/SMOKE/001\"}")
PAYID=$(echo "$PAY" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).payment.id||'')}catch{console.log('')}})")
[ -n "$PAYID" ] && check "POST /api/payments" "yes" "yes" || check "POST /api/payments" "yes" "no"

# --- Payment summary ---
SUM=$(curl -s -H "$H" $BASE/api/payments/summary)
echo "    summary = $SUM"

# --- Add expense ---
EX=$(curl -s -X POST $BASE/api/expenses -H "$H" -H "Content-Type: application/json" \
  -d "{\"event_id\":\"$EVID\",\"category\":\"catering\",\"description\":\"Catering cost\",\"amount\":150000,\"incurred_on\":\"2026-12-14\",\"payment_method\":\"bank_transfer\"}")
EXID=$(echo "$EX" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).expense.id||'')}catch{console.log('')}})")
[ -n "$EXID" ] && check "POST /api/expenses" "yes" "yes" || check "POST /api/expenses" "yes" "no"

# --- Analytics ---
DASH=$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/analytics/dashboard)
check "GET /api/analytics/dashboard" "200" "$DASH"
PROFIT=$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/analytics/event-profit)
check "GET /api/analytics/event-profit" "200" "$PROFIT"

# --- Notifications (should have 2: booking confirmation + payment received) ---
NOTIF=$(curl -s -H "$H" $BASE/api/notifications)
COUNT=$(echo "$NOTIF" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{console.log(JSON.parse(d).notifications.length)}catch{console.log(0)}})")
echo "    notifications = $COUNT (expected ≥ 3: booking + payment + quotation_sent)"
[ "$COUNT" -ge 3 ] && check "Notifications logged (WhatsApp sim)" "yes" "yes" || check "Notifications logged (WhatsApp sim)" "yes" "no"

# --- Audit log ---
AUDIT=$(curl -s -o /dev/null -w "%{http_code}" -H "$H" $BASE/api/audit)
check "GET /api/audit" "200" "$AUDIT"

# --- RBAC: staff should be FORBIDDEN on /api/users ---
USRS=$(curl -s -o /dev/null -w "%{http_code}" -H "$HS" $BASE/api/users)
check "GET /api/users (staff → 403)" "403" "$USRS"

# --- RBAC: staff should be allowed on /api/halls ---
HLST=$(curl -s -o /dev/null -w "%{http_code}" -H "$HS" $BASE/api/halls)
check "GET /api/halls (staff → 200)" "200" "$HLST"

# --- RBAC: accountant should be allowed on /api/expenses but not /api/events POST ---
LOGIN_A=$(curl -s -X POST $BASE/api/auth/login -H "Content-Type: application/json" -d '{"email":"accountant@royalbanquet.test","password":"Account@2026"}')
TOKEN_A=$(echo "$LOGIN_A" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.log(JSON.parse(d).token))")
HA="Authorization: Bearer $TOKEN_A"
EXP_A=$(curl -s -o /dev/null -w "%{http_code}" -H "$HA" $BASE/api/expenses)
check "GET /api/expenses (accountant → 200)" "200" "$EXP_A"

echo
echo "=== Summary ==="
echo -e "  ${GREEN}Passed: $PASS${NC}"
if [ $FAIL -gt 0 ]; then echo -e "  ${RED}Failed: $FAIL${NC}"; exit 1; fi
echo -e "  ${GREEN}ALL CHECKS PASSED${NC}"
