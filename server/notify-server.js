/* Optional SMS server for the Welth Gym website (Node 18+, no packages needed).
   It receives requests from script.js and sends SMS through Africa's Talking.
   NOT TESTED against a live account: check it with a test number before going live.

   Run:
     AT_USERNAME=yourname AT_API_KEY=xxxx CLUB_PHONE=+256700000000 \
     ALLOWED_ORIGIN=https://yourwebsite.com node notify-server.js
   Then put  https://your-server/notify  into NOTIFY_ENDPOINT in script.js.

   The server writes the SMS text itself, so nobody can use it to send their own messages.
   It also limits how often one address can call it. */
const http = require("http");

const PORT = process.env.PORT || 3000;
const { AT_USERNAME, AT_API_KEY, CLUB_PHONE, ALLOWED_ORIGIN = "*" } = process.env;
const CLUB = "Wellth Gym Club";
const hits = new Map(); // ip -> [timestamps]

function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(function (t) { return now - t < 60 * 60 * 1000; });
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 10; // 10 requests per hour per address
}

const clean = function (v, n) { return String(v || "").replace(/[\r\n]+/g, " ").slice(0, n || 100); };

function clientText(kind, d) {
  const name = clean(d.name, 40);
  if (kind === "payment") return CLUB + ": Thanks " + name + ", We have received your payment of UGX " + Number(d.amount || 0).toLocaleString("en-UG") + " for " + clean(d.plan, 80) + " (ref " + clean(d.reference, 30) + "). We'll confirm your membership soon.";
  if (kind === "mentorship") return CLUB + ": Hi " + name + ", We have received your mentorship request for " + clean(d.date, 12) + " at " + clean(d.time, 10) + ". A mentor will confirm your time within one working day.";
  if (kind === "register") return CLUB + ": Welcome " + name + "! Your account is ready. Log in with this phone number.";
  return null;
}

function clubText(kind, to, d) {
  return "New " + kind + " from " + clean(d.name, 40) + " " + to + ": " +
    clean(kind === "payment" ? d.plan + " UGX " + d.amount + " " + d.network + " ref " + d.reference
      : kind === "mentorship" ? d.focus + ", " + d.mode + ", " + d.date + " " + d.time
      : kind === "register" ? "new member" + (d.email ? " " + d.email : "")
      : "", 120);
}

async function sendSms(to, message) {
  const res = await fetch("https://api.africastalking.com/version1/messaging", {
    method: "POST",
    headers: { apiKey: AT_API_KEY, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ username: AT_USERNAME, to: to, message: message }).toString()
  });
  if (!res.ok) throw new Error("SMS provider returned " + res.status);
}

http.createServer(function (req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  if (req.method !== "POST" || req.url !== "/notify") { res.writeHead(404); return res.end(); }
  if (limited(req.socket.remoteAddress)) { res.writeHead(429); return res.end(); }

  let raw = "";
  req.on("data", function (c) { raw += c; if (raw.length > 20000) req.destroy(); });
  req.on("end", async function () {
    try {
      const body = JSON.parse(raw);
      const to = String(body.to || "");
      const text = clientText(body.kind, body.details || {});
      if (!/^\+\d{10,15}$/.test(to) || !text) { res.writeHead(400); return res.end(); }
      await sendSms(to, text);
      if (CLUB_PHONE) await sendSms(CLUB_PHONE, clubText(body.kind, to, body.details || {})).catch(function () {});
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
    } catch (e) {
      console.error(e.message);
      res.writeHead(500); res.end();
    }
  });
}).listen(PORT, function () { console.log("Notify server on port " + PORT); });
