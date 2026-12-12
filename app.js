// Practice page for an airaptr vault card. Reads the card from the URL fragment (never sent to any server),
// says the chant aloud, checks what you say back, and proves it by actually unlocking the card's key here.
(function () {
  "use strict";
  var LOCK_AAD = "airaptr-vault key", N = 131072, R = 8, P = 1;
  var $ = function (id) { return document.getElementById(id); };
  var hash = location.hash.slice(1);
  if (hash) history.replaceState(null, "", location.pathname);  // keep the card out of the address bar and history
  var card = parse(hash);
  if (!card) return;

  $("label").textContent = card.label;
  $("intro").textContent = "Hear the chant, then say it back. When you get it right, this phone unlocks the card's key to prove the chant works.";
  $("practice").hidden = false;
  var tiles = $("tiles");
  card.words.forEach(function (w) { var s = document.createElement("span"); s.textContent = w; tiles.appendChild(s); });

  $("hear").onclick = function () { speak(card.words); };
  $("reveal").onclick = function () {
    var hidden = tiles.classList.toggle("hidden");
    this.textContent = hidden ? "Show words" : "Hide words";
  };
  // Speak something from the tap itself so iPhone lets the "Confirmed" line play when the check finishes.
  $("check").onclick = function () { say("Checking."); check($("said").value); };
  $("said").onkeydown = function (e) { if (e.key === "Enter") { say("Checking."); check(this.value); } };
  if ("speechSynthesis" in window && speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = voice;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    $("listen").hidden = false; $("listen-note").hidden = false;
    $("listen").onclick = function () {
      var rec = new SR(); rec.lang = "en-US"; rec.interimResults = false; rec.maxAlternatives = 1;
      $("result").className = ""; $("result").textContent = "Listening…";
      rec.onresult = function (e) { var t = e.results[0][0].transcript; $("said").value = t.toUpperCase(); check(t); };
      rec.onerror = function () { $("result").textContent = "I couldn't hear that. Try again, or type it."; };
      rec.start();
    };
  }

  function parse(h) {
    var parts = h.split("/");
    if (parts.length < 4 || parts[0] !== "v1") return null;
    try {
      var words = parts[1].toUpperCase().split("-").filter(Boolean);
      var blob = b64url(parts[2]);
      if (words.length !== 7 || blob.length < 16 + 12 + 32 + 16) return null;
      return { words: words, salt: blob.slice(0, 16), nonce: blob.slice(16, 28), ct: blob.slice(28),
               label: decodeURIComponent(parts.slice(3).join("/")) || "Your vault card" };
    } catch (e) { return null; }
  }
  function b64url(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function utf8(s) { return new TextEncoder().encode(s); }
  function words(s) { return s.toUpperCase().split(/[\s,.\-]+/).filter(Boolean); }

  // iPhone Safari: speak from the tap itself, as ONE utterance, never right after cancel() (it drops it).
  function voice() {
    var vs = ("speechSynthesis" in window) ? speechSynthesis.getVoices() : [];
    return vs.filter(function (v) { return /^en[-_]US/i.test(v.lang) && v.localService; })[0]
        || vs.filter(function (v) { return /^en/i.test(v.lang); })[0] || null;
  }
  function utter(text, rate) {
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate || 0.85; u.volume = 1;
    var v = voice(); if (v) u.voice = v;
    return u;
  }
  function speak(list) {
    if (!("speechSynthesis" in window)) { $("result").textContent = "This browser can't speak. Read the words instead."; return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); setTimeout(function () { speak(list); }, 250); return; }
    var spans = tiles.children, u = utter(list.map(function (w) { return w.toLowerCase(); }).join(",   ") + ".", 0.75);
    var i = 0, timer = null;
    function mark(k) { for (var j = 0; j < spans.length; j++) spans[j].classList.toggle("speaking", j === k); }
    u.onstart = function () { mark(0); timer = setInterval(function () { if (++i < spans.length) mark(i); }, 1100); };
    u.onboundary = function (e) {   // where supported, follow the voice exactly
      if (e.name && e.name !== "word") return;
      clearInterval(timer); var before = u.text.slice(0, e.charIndex).split(",").length - 1; mark(Math.min(before, 6));
    };
    u.onend = u.onerror = function () { clearInterval(timer); mark(-1); };
    speechSynthesis.resume();
    speechSynthesis.speak(u);
    $("result").className = "";
    $("result").textContent = "No sound? Turn off the silent switch and turn the volume up.";
  }
  function say(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.resume(); speechSynthesis.speak(utter(text, 0.95));
  }

  function check(text) {
    var said = words(text), spans = tiles.children, right = 0;
    for (var i = 0; i < 7; i++) {
      var ok = said[i] === card.words[i];
      spans[i].classList.toggle("ok", ok); spans[i].classList.toggle("bad", !ok);
      if (ok) right++;
    }
    var res = $("result");
    if (right < 7 || said.length !== 7) {
      res.className = "bad";
      res.textContent = right + " of 7 right" + (said.length !== 7 ? " (it's exactly seven words)" : "") + ". Try again.";
      return;
    }
    res.className = ""; res.textContent = "All seven right. Unlocking the key to prove it…";
    $("progress").hidden = false;
    setTimeout(function () { unlock(said.join(" ")); }, 30);
  }

  function unlock(chant) {
    var key;
    try {
      key = Scrypt.derive(utf8(chant), card.salt, N, R, P, 32, function (f) { $("bar").style.width = Math.round(f * 100) + "%"; });
    } catch (e) { return done(false, "This phone ran out of memory checking the key. Try on a computer."); }
    $("bar").style.width = "100%";
    crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"])
      .then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: card.nonce, additionalData: utf8(LOCK_AAD) }, k, card.ct); })
      .then(function (raw) { done(raw.byteLength === 32); }, function () { done(false); });
  }
  function done(ok, why) {
    $("progress").hidden = true;
    var res = $("result");
    res.className = ok ? "ok" : "bad";
    res.textContent = ok ? "✓ Confirmed. This chant unlocks " + card.label + "."
                         : (why || "✗ The words match the card, but the key didn't unlock. This card may be damaged or replaced; check it with `vault card` on your Mac.");
    if (ok) { say("Confirmed. Your chant works."); if (navigator.vibrate) navigator.vibrate([60, 60, 120]); }
  }
})();
