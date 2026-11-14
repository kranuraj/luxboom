"""Read-only: the latest security-log entries about sign-ins and passwords, and the logins' session state."""
import json, os, urllib.request
BASE = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/"
KEY = os.environ["SUPABASE_SERVICE_KEY"]
def get(path):
    req = urllib.request.Request(BASE + path, headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)
events = get("security_events?select=at,event,username,detail&order=at.desc&limit=60"
             "&event=in.(login_failed,login_ok,device_limit,password_changed,password_wrong,password_attempt,rate_limited,admin_action)")
for e in events:
    print(e["at"][:19], e["event"], e.get("username"), "|", (e.get("detail") or "")[:260])
print("---- profiles with saved sessions")
for p in get("profiles?select=username,status,is_admin,active_session,active_sessions,expires_at,terms_version&is_admin=eq.false&order=created_at.desc&limit=8"):
    print(p)
