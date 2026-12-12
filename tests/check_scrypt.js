function run(argv) {
  var app = Application.currentApplication(); app.includeStandardAdditions = true;
  eval(app.read(Path(argv[0])));
  function bytes(s) { var u = []; for (var i = 0; i < s.length; i++) u.push(s.charCodeAt(i)); return new Uint8Array(u); }
  function hex(a) { var s = ""; for (var i = 0; i < a.length; i++) s += ("0" + a[i].toString(16)).slice(-2); return s; }
  var t = Date.now();
  var out = [hex(Scrypt.sha256(bytes("abc"))),
             hex(Scrypt.derive(bytes("password"), bytes("NaCl"), 1024, 8, 16, 64)),
             hex(Scrypt.derive(bytes("FORGE ANVIL BLADE RUNE SHARD SMELT TEMPER"), bytes("0123456789abcdef"), 131072, 8, 1, 32))];
  return out.join("\n") + "\n" + (Date.now() - t) + "ms";
}
