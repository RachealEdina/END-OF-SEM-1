/* site script: open badge, calculator, class filter, notices, booking, login */
const PHONE = "256771064608"; // club WhatsApp number, no + sign

/* open / closed badge in the header */
const HOURS = { // [open hour, close hour] in 24h; null = closed
  0: [8, 19], 1: [5.5, 23], 2: [5.5, 23], 3: [5.5, 23],
  4: [5.5, 23], 5: [5.5, 23], 6: [7, 21]
};
const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday",];

function fmt(h) {
  const hr = Math.floor(h), min = h % 1 ? "30" : "00";
  const suffix = hr >= 12 ? "pm" : "am";
  return ((hr + 11) % 12 + 1) + ":" + min + suffix;
}

function updateStatus() {
  const badge = document.getElementById("open-status");
  if (!badge) return;
  const now = new Date();
  const hourNow = now.getHours() + now.getMinutes() / 60;
  const today = HOURS[now.getDay()];
  let text, cls;
  if (hourNow >= today[0] && hourNow < today[1]) {
    text = "Open now until " + fmt(today[1]);
    cls = "open";
  } else if (hourNow < today[0]) {
    text = "Closed. Opens today at " + fmt(today[0]);
    cls = "closed";
  } else {
    const tomorrow = (now.getDay() + 1) % 7;
    text = "Closed. Opens " + DAYS[tomorrow] + " at " + fmt(HOURS[tomorrow][0]);
    cls = "closed";
  }
  badge.textContent = text;
  badge.className = "status " + cls;
}
updateStatus();
setInterval(updateStatus, 60000);

/* price calculator on the pricing page */
function formatUGX(n) { return "UGX " + Math.round(n).toLocaleString("en-UG"); }

function calculate() {
  const planEl = document.getElementById("plan");
  if (!planEl) return;
  const months = Number(document.getElementById("months").value);
  let monthly = Number(planEl.value);
  const actEl = document.getElementById("activity");
  const activity = actEl ? Number(actEl.value) : 0;
  monthly += activity;
  if (document.getElementById("trainer").checked) monthly += 150000;
  let full = monthly * months;
  let discount = 0;
  if (months === 6) discount += 0.10;
  else if (months === 3) discount += 0.05;
  if (document.getElementById("student").checked) discount += 0.15;
  const total = full * (1 - discount);
  const totalEl = document.getElementById("total");
  totalEl.textContent = formatUGX(total);
  totalEl.dataset.amount = Math.round(total);
  totalEl.dataset.summary = planEl.options[planEl.selectedIndex].text.split(",")[0] + (activity ? " + " + actEl.options[actEl.selectedIndex].text.split(",")[0] : "") + (document.getElementById("trainer").checked ? " + personal trainer" : "") + ", " + months + (months === 1 ? " month" : " months");
  const saved = full - total;
  document.getElementById("saving").textContent =
    saved > 0 ? "You save " + formatUGX(saved) + "!" : "Choose 3+ months or student price to save.";
  const actText = activity ? ", activity: " + actEl.options[actEl.selectedIndex].text.split(",")[0] : "";
  const msg = "Hello Welth gym! I'd like to join: " + planEl.options[planEl.selectedIndex].text + actText +
    ", " + months + " month(s). Estimated total " + formatUGX(total) + ".";
  const link = "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(msg);
  document.getElementById("wa-link").href = link;
  const pay = document.getElementById("pay-link");
  if (pay) pay.href = link;
  const bd = document.getElementById("breakdown");
  if (bd) bd.textContent = formatUGX(monthly) + " a month x " + months + (months === 1 ? " month" : " months");
}

/* fill the calculator when someone comes from a package or class card */
(function prefill() {
  const planEl = document.getElementById("plan");
  if (!planEl) return;
  const params = new URLSearchParams(window.location.search);
  function pick(select, key) {
    if (!select || !key) return;
    for (let i = 0; i < select.options.length; i++) {
      if (select.options[i].dataset.key === key) { select.selectedIndex = i; return; }
    }
  }
  pick(planEl, params.get("plan"));
  const activity = params.get("activity");
  if (activity === "trainer") document.getElementById("trainer").checked = true;
  else pick(document.getElementById("activity"), activity);
  if (params.get("plan") || activity) {
    // from an activity card: start on the plan that includes classes
    if (!params.get("plan") && activity !== "trainer") planEl.selectedIndex = 1;
    if (!params.get("plan") && activity === "trainer") planEl.selectedIndex = 0;
  }
  const months = params.get("months");
  if (months) document.getElementById("months").value = months;
})();
document.querySelectorAll(".calc select, .calc input").forEach(function (el) {
  el.addEventListener("change", calculate);
});
calculate();

/* class filter on the classes page */
const buttons = document.querySelectorAll(".filters button");
buttons.forEach(function (btn) {
  btn.addEventListener("click", function () {
    const goal = btn.dataset.goal;
    let shown = 0;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b === btn); });
    document.querySelectorAll("#class-list .card").forEach(function (card) {
      const match = goal === "all" || card.dataset.goals.split(" ").includes(goal);
      card.hidden = !match;
      if (match) shown++;
    });
    document.getElementById("filter-count").textContent =
      shown + (shown === 1 ? " class matches" : " classes match") + " your goal.";
  });
});

/* notices on the page, plus SMS through the small server in /server.
   A browser cannot send SMS on its own. Put the server address below.
   Until then clients only see the notice on the page. */
const NOTIFY_ENDPOINT = ""; // e.g. "https://your-server.example.com/notify"
const CLUB_NAME = "Wellth Gym Club";

function normalizePhone(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "256" + d.slice(1);
  else if (d.length === 9) d = "256" + d;
  return d;
}

function validPhone(raw) {
  const d = normalizePhone(raw);
  return d.length >= 11 && d.length <= 15;
}

/* notice card, bottom right, stays until closed */
function showNotice(title, text, opts) {
  opts = opts || {};
  let stack = document.getElementById("notice-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "notice-stack";
    stack.className = "notice-stack";
    document.body.appendChild(stack);
  }
  const n = document.createElement("div");
  n.className = "notice" + (opts.warn ? " warn" : "");
  n.setAttribute("role", opts.warn ? "alert" : "status");
  const t = document.createElement("strong"); t.textContent = title;
  const p = document.createElement("p"); p.textContent = text;
  const x = document.createElement("button");
  x.type = "button"; x.setAttribute("aria-label", "Close notification"); x.textContent = "×";
  x.addEventListener("click", function () { n.remove(); });
  n.appendChild(t); n.appendChild(p);
  if (opts.link) {
    const a = document.createElement("a");
    a.href = opts.link.href; a.textContent = opts.link.label;
    n.appendChild(a);
  }
  n.appendChild(x);
  stack.appendChild(n);
  return n;
}

/* ask the server to send the SMS; true only if it accepted the request */
function notifyClient(kind, phone, message, details) {
  if (!NOTIFY_ENDPOINT) return Promise.resolve(false);
  const ctl = new AbortController();
  const timer = setTimeout(function () { ctl.abort(); }, 15000);
  return fetch(NOTIFY_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: kind, to: "+" + normalizePhone(phone), message: message, details: details || {} }),
    signal: ctl.signal
  }).then(function (res) { return res.ok; })
    .catch(function () { return false; })
    .then(function (ok) { clearTimeout(timer); return ok; });
}

/* notice shown after trying to send the SMS */
function announce(title, doneText, phone, sent) {
  const num = "+" + normalizePhone(phone);
  showNotice(title, sent
    ? doneText + " We've texted a confirmation to " + num + "."
    : doneText + " We'll use " + num + " to get back to you.");
}

/* mobile money payment on the pricing page */
(function () {
  const form = document.getElementById("pay-form");
  if (!form) return;
  const err = document.getElementById("pay-error");
  const btn = document.getElementById("pay-submit");

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    const phone = document.getElementById("pay-phone").value;
    const name = document.getElementById("pay-name").value.trim();
    const ref = document.getElementById("pay-ref").value.trim();
    const net = document.getElementById("pay-network").value;
    const totalEl = document.getElementById("total");
    const amount = Number(totalEl.dataset.amount || 0);
    const summary = totalEl.dataset.summary || "";
    let problem = "";
    if (!name) problem = "Please enter your name.";
    else if (!validPhone(phone)) problem = "Please enter the mobile money number you paid from.";
    else if (!ref) problem = "Please enter the transaction ID from your payment SMS.";
    else if (!amount) problem = "Choose a package first.";
    err.textContent = problem;
    if (problem) return;

    const message = CLUB_NAME + ": thanks " + name + ", we have your payment of " + formatUGX(amount) +
      " for " + summary + " (" + net + ", ref " + ref + "). We'll confirm your membership soon.";
    btn.disabled = true;
    btn.textContent = "Sending…";
    notifyClient("payment", phone, message, { name: name, amount: amount, plan: summary, network: net, reference: ref })
      .then(function (sent) {
        btn.disabled = false;
        btn.textContent = "I have paid";
        announce("Payment noted", "Thanks, " + name + ". We have your payment of " + formatUGX(amount) + " for " + summary + ".", phone, sent);
        form.reset();
      });
  });
})();

/* mentorship booking form */
(function () {
  var form = document.getElementById("booking-form");
  if (!form) return;
  var dateEl = document.getElementById("date");
  var slotsEl = document.getElementById("slots");
  var hint = document.getElementById("slot-hint");
  var errorEl = document.getElementById("form-error");
  var box = document.getElementById("confirmation");
  var selectedSlot = "";

  // session start times (24h), Mon to Sat, last one at 4pm
  var START = [9, 10, 11, 12, 14, 15, 16];

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function label(h) { return ((h + 11) % 12 + 1) + ":00 " + (h >= 12 ? "pm" : "am"); }

  var today = new Date();
  dateEl.min = iso(today);

  function renderSlots() {
    selectedSlot = "";
    slotsEl.innerHTML = "";
    if (!dateEl.value) { hint.textContent = "Choose a date to see times."; return; }
    var parts = dateEl.value.split("-");
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (d.getDay() === 0) { hint.textContent = "Mentorship is not offered on Sundays. Please pick another day."; return; }
    var isToday = iso(d) === iso(new Date());
    var nowH = new Date().getHours() + new Date().getMinutes() / 60;
    var count = 0;
    START.forEach(function (h) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label(h);
      b.setAttribute("aria-pressed", "false");
      if (isToday && h <= nowH + 1) b.disabled = true; else count++;
      b.addEventListener("click", function () {
        slotsEl.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        selectedSlot = b.textContent;
      });
      slotsEl.appendChild(b);
    });
    hint.textContent = count ? "Tap a time to select it." : "No times left today. Please pick another date.";
  }
  dateEl.addEventListener("change", renderSlots);

  function nice(value) {
    var p = value.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString("en-UG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = form.elements;
    var problem = "";
    if (!f.name.value.trim()) problem = "Please enter your name.";
    else if (f.phone.value.replace(/\D/g, "").length < 9) problem = "Please enter a valid phone or WhatsApp number.";
    else if (!f.focus.value) problem = "Please choose what you would like support with.";
    else if (!f.mode.value) problem = "Please choose how you would like to meet.";
    else if (!f.date.value) problem = "Please choose a date.";
    else if (new Date(f.date.value + "T00:00:00").getDay() === 0) problem = "Mentorship is not offered on Sundays.";
    else if (!selectedSlot) problem = "Please pick a time.";
    else if (!f.consent.checked) problem = "Please tick the box to confirm you agree.";
    errorEl.textContent = problem;
    if (problem) return;

    var rows = [
      ["Name", f.name.value.trim()],
      ["Phone / WhatsApp", f.phone.value.trim()],
      ["Support with", f.focus.value],
      ["Meeting", f.mode.value],
      ["Date", nice(f.date.value)],
      ["Time", selectedSlot]
    ];
    var dl = document.getElementById("summary");
    dl.innerHTML = "";
    var msg = "Hello Welth Gym! I'd like to book a mental health mentorship session.\n";
    rows.forEach(function (r) {
      var dt = document.createElement("dt"); dt.textContent = r[0];
      var dd = document.createElement("dd"); dd.textContent = r[1];
      dl.appendChild(dt); dl.appendChild(dd);
      msg += r[0] + ": " + r[1] + "\n";
    });
    if (f.notes.value.trim()) msg += "Notes: " + f.notes.value.trim() + "\n";
    document.getElementById("mentor-wa").href = "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(msg);
    form.hidden = true;
    box.hidden = false;
    box.focus();

    var phone = f.phone.value;
    var who = f.name.value.trim();
    var text = CLUB_NAME + ": hi " + who + ", we have your mentorship request for " + nice(f.date.value) + " at " + selectedSlot +
      " (" + f.mode.value + "). A mentor will confirm your time on this number within one working day.";
    notifyClient("mentorship", phone, text, {
      name: who, email: f.email.value, focus: f.focus.value, mode: f.mode.value,
      date: f.date.value, time: selectedSlot, notes: f.notes.value.trim()
    }).then(function (sent) {
      announce("Request received", "We have your request for " + nice(f.date.value) + " at " + selectedSlot + ".", phone, sent);
    });
  });

  document.getElementById("edit-booking").addEventListener("click", function () {
    box.hidden = true;
    form.hidden = false;
  });
})();

/* login and register page */
(function () {
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  if (!loginForm || !regForm) return;

  const KEY = "ironpulse_accounts";
  const SESSION = "ironpulse_session";
  const tabLogin = document.getElementById("tab-login");
  const tabReg = document.getElementById("tab-register");
  const box = document.getElementById("session-box");

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(accounts) {
    try { localStorage.setItem(KEY, JSON.stringify(accounts)); return true; } catch (e) { return false; }
  }
  function hex(buf) {
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  function randomSalt() { return hex(crypto.getRandomValues(new Uint8Array(16))); }
  function hashPassword(password, saltHex) {
    const enc = new TextEncoder();
    const salt = new Uint8Array(saltHex.match(/../g).map(function (h) { return parseInt(h, 16); }));
    return crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]).then(function (key) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" }, key, 256);
    }).then(hex);
  }

  function showTab(which) {
    const reg = which === "register";
    tabLogin.setAttribute("aria-selected", String(!reg));
    tabReg.setAttribute("aria-selected", String(reg));
    loginForm.hidden = reg;
    regForm.hidden = !reg;
    box.hidden = true;
  }
  tabLogin.addEventListener("click", function () { showTab("login"); });
  tabReg.addEventListener("click", function () { showTab("register"); });
  if (new URLSearchParams(window.location.search).get("tab") === "register") showTab("register");

  function showSession(name) {
    loginForm.hidden = true; regForm.hidden = true;
    document.querySelector(".tabs").hidden = true;
    box.hidden = false;
    document.getElementById("session-title").textContent = "Welcome, " + name;
    document.getElementById("session-text").textContent = "You are logged in. See you at the gym!";
  }
  document.getElementById("logout-btn").addEventListener("click", function () {
    try { sessionStorage.removeItem(SESSION); } catch (e) {}
    document.querySelector(".tabs").hidden = false;
    showTab("login");
  });
  try {
    const current = sessionStorage.getItem(SESSION);
    const acc = load()[current];
    if (acc) showSession(acc.name);
  } catch (e) {}

  /* register */
  regForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const name = document.getElementById("reg-name").value.trim();
    const phoneRaw = document.getElementById("reg-phone").value;
    const email = document.getElementById("reg-email").value.trim();
    const pw = document.getElementById("reg-password").value;
    const err = document.getElementById("reg-error");
    const btn = document.getElementById("reg-submit");
    let problem = "";
    if (!name) problem = "Please enter your name.";
    else if (!validPhone(phoneRaw)) problem = "Please enter a valid phone number.";
    else if (email && !/^\S+@\S+\.\S+$/.test(email)) problem = "That email does not look right.";
    else if (pw.length < 8) problem = "Your password needs 8 or more characters.";
    else if (pw !== document.getElementById("reg-confirm").value) problem = "The two passwords do not match.";
    else if (!document.getElementById("reg-consent").checked) problem = "Please tick the box to agree.";
    else if (!window.crypto || !crypto.subtle) problem = "This page must be opened over https to create an account.";
    const phone = normalizePhone(phoneRaw);
    const accounts = load();
    if (!problem && accounts[phone]) problem = "This number is already registered. Please log in.";
    err.textContent = problem;
    if (problem) return;

    btn.disabled = true; btn.textContent = "Creating…";
    const salt = randomSalt();
    hashPassword(pw, salt).then(function (hash) {
      accounts[phone] = { name: name, email: email, salt: salt, hash: hash };
      if (!save(accounts)) { err.textContent = "Your browser would not let us save the account."; return; }
      const message = CLUB_NAME + ": welcome " + name + "! Your account is ready. Log in with this phone number.";
      return notifyClient("register", phoneRaw, message, { name: name, email: email }).then(function (sent) {
        announce("Account created", "Welcome to Welth Gym, " + name + ".You can now login.", phoneRaw, sent);
        regForm.reset();
        showTab("login");
        document.getElementById("login-phone").value = phoneRaw;
      });
    }).catch(function () {
      err.textContent = "Something went wrong. Please try again.";
    }).then(function () {
      btn.disabled = false; btn.textContent = "Create my account";
    });
  });

  /* login */
  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    const err = document.getElementById("login-error");
    const phone = normalizePhone(document.getElementById("login-phone").value);
    const pw = document.getElementById("login-password").value;
    const acc = load()[phone];
    const bad = "That phone number or password is not right.";
    if (!phone || !pw) { err.textContent = bad; return; }
    if (!window.crypto || !crypto.subtle) { err.textContent = "This page must be opened over https to log in."; return; }
    if (!acc) { err.textContent = bad; return; }
    hashPassword(pw, acc.salt).then(function (hash) {
      if (hash !== acc.hash) { err.textContent = bad; return; }
      err.textContent = "";
      try { sessionStorage.setItem(SESSION, phone); } catch (e2) {}
      loginForm.reset();
      showSession(acc.name);
      showNotice("Logged in", "Welcome back, " + acc.name + ".");
    });
  });
})();
