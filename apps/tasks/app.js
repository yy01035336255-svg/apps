(function () {
  "use strict";

  var cfg = window.__APP_CONFIG__ || {};
  var ready = !!(cfg.url && cfg.key && cfg.app);
  var SESSION_KEY = "session:" + (cfg.app || "app");
  var state = { mode: "login", session: null };

  function $(id) { return document.getElementById(id); }

  var appNameEl = $("appName"), signOutBtn = $("signOut"),
      authView = $("authView"), mainView = $("mainView"),
      tabLogin = $("tabLogin"), tabSignup = $("tabSignup"),
      authForm = $("authForm"), emailEl = $("email"), passEl = $("password"),
      authSubmit = $("authSubmit"), authMsg = $("authMsg"),
      itemForm = $("itemForm"), titleEl = $("title"), noteEl = $("note"),
      formMsg = $("formMsg"), listMsg = $("listMsg"), listEl = $("list");

  if (cfg.name) { document.title = cfg.name; appNameEl.textContent = cfg.name; }

  function say(node, text, isErr) {
    node.textContent = text || "";
    node.className = "msg" + (isErr ? " err" : "");
  }

  function baseUrl() { return String(cfg.url).replace(/\/+$/, ""); }

  function request(path, opts) {
    opts = opts || {};
    var headers = { "apikey": cfg.key, "Content-Type": "application/json" };
    if (opts.token) headers["Authorization"] = "Bearer " + opts.token;
    if (opts.headers) { for (var k in opts.headers) headers[k] = opts.headers[k]; }
    return fetch(baseUrl() + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
        if (!res.ok) {
          var m = (data && (data.msg || data.message || data.error_description || data.error || data.hint)) || ("HTTP " + res.status);
          var err = new Error(m);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function saveSession(s) {
    state.session = s || null;
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* التخزين مقفول */ }
  }

  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }

  function showAuth() { authView.hidden = false; mainView.hidden = true; signOutBtn.hidden = true; }
  function showMain() { authView.hidden = true; mainView.hidden = false; signOutBtn.hidden = false; }

  function setMode(mode) {
    state.mode = mode;
    var login = mode === "login";
    tabLogin.className = "tab" + (login ? " active" : "");
    tabSignup.className = "tab" + (login ? "" : " active");
    authSubmit.textContent = login ? "دخول" : "إنشاء حساب";
    passEl.setAttribute("autocomplete", login ? "current-password" : "new-password");
  }

  function toSession(data) {
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      email: (data.user && data.user.email) || "",
      expires_at: Date.now() + ((data.expires_in || 3600) - 60) * 1000
    };
  }

  function signedIn(data) {
    saveSession(toSession(data));
    showMain();
    loadItems();
  }

  function signIn(email, password) {
    return request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email: email, password: password }
    }).then(function (data) { signedIn(data); });
  }

  function signUp(email, password) {
    var redirectTo = location.origin + location.pathname;
    return request("/auth/v1/signup", {
      method: "POST",
      body: { email: email, password: password, options: { emailRedirectTo: redirectTo } }
    }).then(function (data) {
      if (data && data.access_token) { signedIn(data); return; }
      setMode("login");
      say(authMsg, "اتعمل الحساب. افتح إيميلك وأكّد الحساب، وبعدها ادخل من تاب الدخول.");
    });
  }

  function renderItems(rows) {
    listEl.textContent = "";
    rows.forEach(function (row) {
      var li = document.createElement("li");
      li.className = "item";

      var body = document.createElement("div");
      body.className = "body";

      var h2 = document.createElement("h2");
      h2.textContent = row.title || "";
      body.appendChild(h2);

      if (row.note) {
        var p = document.createElement("p");
        p.textContent = row.note;
        body.appendChild(p);
      }

      var t = document.createElement("time");
      t.textContent = String(row.created_at || "").slice(0, 10);
      body.appendChild(t);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "del";
      del.textContent = "حذف";
      del.addEventListener("click", function () { removeItem(row.id, del); });

      li.appendChild(body);
      li.appendChild(del);
      listEl.appendChild(li);
    });
  }

  function loadItems() {
    if (!state.session) return;
    say(listMsg, "بحمّل…");
    request("/rest/v1/app_items?select=id,title,note,created_at&app=eq." + encodeURIComponent(cfg.app) + "&order=created_at.desc", {
      token: state.session.access_token
    }).then(function (rows) {
      rows = rows || [];
      renderItems(rows);
      say(listMsg, rows.length ? "" : "مفيش عناصر بعد. أضف أول واحد من فوق.");
    }).catch(handleAuthError(listMsg));
  }

  function handleAuthError(node) {
    return function (err) {
      if (err.status === 401 || err.status === 403) {
        saveSession(null);
        showAuth();
        say(authMsg, "الجلسة انتهت. ادخل تاني.", true);
        return;
      }
      say(node, "مشكلة: " + err.message, true);
    };
  }

  function addItem(title, note) {
    return request("/rest/v1/app_items", {
      method: "POST",
      token: state.session.access_token,
      headers: { "Prefer": "return=representation" },
      body: { app: cfg.app, title: title, note: note }
    }).then(function () {
      titleEl.value = "";
      noteEl.value = "";
      say(formMsg, "اتضاف.");
      loadItems();
    });
  }

  function removeItem(id, btn) {
    btn.disabled = true;
    request("/rest/v1/app_items?id=eq." + encodeURIComponent(id), {
      method: "DELETE",
      token: state.session.access_token
    }).then(function () { loadItems(); })
      .catch(function (err) { btn.disabled = false; say(listMsg, "مشكلة في الحذف: " + err.message, true); });
  }

  tabLogin.addEventListener("click", function () { setMode("login"); say(authMsg, ""); });
  tabSignup.addEventListener("click", function () { setMode("signup"); say(authMsg, ""); });

  authForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!ready) return;
    var email = emailEl.value.trim();
    var password = passEl.value;
    if (!email || email.indexOf("@") < 1) { say(authMsg, "اكتب إيميل صح.", true); return; }
    if (password.length < 6) { say(authMsg, "كلمة السر 6 حروف على الأقل.", true); return; }
    authSubmit.disabled = true;
    say(authMsg, "لحظة…");
    var job = state.mode === "login" ? signIn(email, password) : signUp(email, password);
    job.then(function () { say(authMsg, ""); })
      .catch(function (err) {
        var text = err.message || "";
        if (/Invalid login credentials/i.test(text)) text = "الإيميل أو كلمة السر غلط.";
        else if (/already registered/i.test(text)) text = "الإيميل ده متسجل قبل كده. جرّب الدخول.";
        else if (/Email not confirmed/i.test(text)) text = "لازم تأكيد الإيميل الأول.";
        say(authMsg, text, true);
      })
      .then(function () { authSubmit.disabled = false; });
  });

  itemForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var title = titleEl.value.trim();
    var note = noteEl.value.trim();
    if (!title) { say(formMsg, "العنوان مطلوب.", true); return; }
    say(formMsg, "بحفظ…");
    addItem(title, note).catch(handleAuthError(formMsg));
  });

  signOutBtn.addEventListener("click", function () {
    saveSession(null);
    renderItems([]);
    say(listMsg, "");
    showAuth();
    setMode("login");
  });

  setMode("login");
  if (!ready) {
    authSubmit.disabled = true;
    say(authMsg, "الإعدادات ناقصة: ملف config.js مش متولّد صح.", true);
    showAuth();
    return;
  }
  var saved = readSession();
  if (saved && saved.access_token && saved.expires_at > Date.now()) {
    state.session = saved;
    showMain();
    loadItems();
  } else {
    saveSession(null);
    showAuth();
  }
})();
