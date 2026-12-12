// scrypt (RFC 7914) with SHA-256 / HMAC / PBKDF2 in plain JavaScript: no libraries, works offline.
// Checked against Python's hashlib.scrypt in tests/check_scrypt.sh.
var Scrypt = (function () {
  var K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,
    0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,
    0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,
    0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,
    0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  function sha256(msg) {
    var h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    var l = msg.length, bl = ((l + 9 + 63) >> 6) << 6, p = new Uint8Array(bl);
    p.set(msg); p[l] = 0x80; var bits = l * 8;
    p[bl - 4] = bits >>> 24; p[bl - 3] = bits >>> 16; p[bl - 2] = bits >>> 8; p[bl - 1] = bits;
    p[bl - 5] = Math.floor(bits / 4294967296);
    var w = new Uint32Array(64);
    for (var o = 0; o < bl; o += 64) {
      for (var i = 0; i < 16; i++) w[i] = (p[o+4*i] << 24) | (p[o+4*i+1] << 16) | (p[o+4*i+2] << 8) | p[o+4*i+3];
      for (i = 16; i < 64; i++) {
        var a = w[i-15], b = w[i-2];
        var s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        var s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
      }
      var A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
        var t1 = (H + S1 + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
        var S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
        var t2 = (S0 + ((A & B) ^ (A & C) ^ (B & C))) | 0;
        H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
      }
      h[0] += A; h[1] += B; h[2] += C; h[3] += D; h[4] += E; h[5] += F; h[6] += G; h[7] += H;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) { out[4*i] = h[i] >>> 24; out[4*i+1] = h[i] >>> 16; out[4*i+2] = h[i] >>> 8; out[4*i+3] = h[i]; }
    return out;
  }
  function concat(a, b) { var c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; }
  function hmac(key, msg) {
    if (key.length > 64) key = sha256(key);
    var k = new Uint8Array(64); k.set(key);
    var ip = new Uint8Array(64), op = new Uint8Array(64);
    for (var i = 0; i < 64; i++) { ip[i] = k[i] ^ 0x36; op[i] = k[i] ^ 0x5c; }
    return sha256(concat(op, sha256(concat(ip, msg))));
  }
  function pbkdf2(pw, salt, dkLen) {  // one iteration, as scrypt uses it
    var out = new Uint8Array(dkLen), blocks = Math.ceil(dkLen / 32);
    for (var i = 1; i <= blocks; i++) {
      var u = hmac(pw, concat(salt, new Uint8Array([i >>> 24, i >>> 16, i >>> 8, i])));
      out.set(u.subarray(0, Math.min(32, dkLen - (i - 1) * 32)), (i - 1) * 32);
    }
    return out;
  }
  // Salsa20/8 core and BlockMix on flat word arrays, with no allocation in the hot loop.
  function salsaXor(T, Bi, X, xo) {  // X[xo..xo+16] ^= T[Bi..Bi+16], then Salsa20/8 in place
    var j0 = X[xo] ^= T[Bi], j1 = X[xo+1] ^= T[Bi+1], j2 = X[xo+2] ^= T[Bi+2], j3 = X[xo+3] ^= T[Bi+3],
        j4 = X[xo+4] ^= T[Bi+4], j5 = X[xo+5] ^= T[Bi+5], j6 = X[xo+6] ^= T[Bi+6], j7 = X[xo+7] ^= T[Bi+7],
        j8 = X[xo+8] ^= T[Bi+8], j9 = X[xo+9] ^= T[Bi+9], j10 = X[xo+10] ^= T[Bi+10], j11 = X[xo+11] ^= T[Bi+11],
        j12 = X[xo+12] ^= T[Bi+12], j13 = X[xo+13] ^= T[Bi+13], j14 = X[xo+14] ^= T[Bi+14], j15 = X[xo+15] ^= T[Bi+15];
    var x0=j0,x1=j1,x2=j2,x3=j3,x4=j4,x5=j5,x6=j6,x7=j7,x8=j8,x9=j9,x10=j10,x11=j11,x12=j12,x13=j13,x14=j14,x15=j15,u;
    for (var i = 0; i < 8; i += 2) {
      u=x0+x12; x4^=u<<7|u>>>25; u=x4+x0; x8^=u<<9|u>>>23; u=x8+x4; x12^=u<<13|u>>>19; u=x12+x8; x0^=u<<18|u>>>14;
      u=x5+x1; x9^=u<<7|u>>>25; u=x9+x5; x13^=u<<9|u>>>23; u=x13+x9; x1^=u<<13|u>>>19; u=x1+x13; x5^=u<<18|u>>>14;
      u=x10+x6; x14^=u<<7|u>>>25; u=x14+x10; x2^=u<<9|u>>>23; u=x2+x14; x6^=u<<13|u>>>19; u=x6+x2; x10^=u<<18|u>>>14;
      u=x15+x11; x3^=u<<7|u>>>25; u=x3+x15; x7^=u<<9|u>>>23; u=x7+x3; x11^=u<<13|u>>>19; u=x11+x7; x15^=u<<18|u>>>14;
      u=x0+x3; x1^=u<<7|u>>>25; u=x1+x0; x2^=u<<9|u>>>23; u=x2+x1; x3^=u<<13|u>>>19; u=x3+x2; x0^=u<<18|u>>>14;
      u=x5+x4; x6^=u<<7|u>>>25; u=x6+x5; x7^=u<<9|u>>>23; u=x7+x6; x4^=u<<13|u>>>19; u=x4+x7; x5^=u<<18|u>>>14;
      u=x10+x9; x11^=u<<7|u>>>25; u=x11+x10; x8^=u<<9|u>>>23; u=x8+x11; x9^=u<<13|u>>>19; u=x9+x8; x10^=u<<18|u>>>14;
      u=x15+x14; x12^=u<<7|u>>>25; u=x12+x15; x13^=u<<9|u>>>23; u=x13+x12; x14^=u<<13|u>>>19; u=x14+x13; x15^=u<<18|u>>>14;
    }
    X[xo]=x0+j0; X[xo+1]=x1+j1; X[xo+2]=x2+j2; X[xo+3]=x3+j3; X[xo+4]=x4+j4; X[xo+5]=x5+j5; X[xo+6]=x6+j6; X[xo+7]=x7+j7;
    X[xo+8]=x8+j8; X[xo+9]=x9+j9; X[xo+10]=x10+j10; X[xo+11]=x11+j11; X[xo+12]=x12+j12; X[xo+13]=x13+j13; X[xo+14]=x14+j14; X[xo+15]=x15+j15;
  }
  // BlockMix: reads B (2r blocks), writes Y in the scrypt shuffle order, using a 16-word scratch S
  function blockMix(B, Y, S, r) {
    var last = (2 * r - 1) * 16;
    for (var j = 0; j < 16; j++) S[j] = B[last + j];
    for (var i = 0; i < 2 * r; i++) {
      salsaXor(B, i * 16, S, 0);
      var d = (i % 2 ? r + (i >> 1) : (i >> 1)) * 16;
      for (j = 0; j < 16; j++) Y[d + j] = S[j];
    }
  }
  function derive(password, salt, N, r, p, dkLen, onProgress) {
    var B = pbkdf2(password, salt, p * 128 * r), n32 = 32 * r;
    var V = new Uint32Array(n32 * N), X = new Uint32Array(n32), Y = new Uint32Array(n32), S = new Uint32Array(16), q, i, t;
    for (var k = 0; k < p; k++) {
      var off = k * 128 * r;
      for (i = 0; i < n32; i++) { q = off + 4 * i; X[i] = B[q] | (B[q+1] << 8) | (B[q+2] << 16) | (B[q+3] << 24); }
      for (i = 0; i < N; i++) {
        V.set(X, i * n32); blockMix(X, Y, S, r); t = X; X = Y; Y = t;
        if (onProgress && !(i & 8191)) onProgress(i / (2 * N));
      }
      for (i = 0; i < N; i++) {
        var vo = (X[(2 * r - 1) * 16] & (N - 1)) * n32;
        for (t = 0; t < n32; t++) X[t] ^= V[vo + t];
        blockMix(X, Y, S, r); t = X; X = Y; Y = t;
        if (onProgress && !(i & 8191)) onProgress(0.5 + i / (2 * N));
      }
      for (i = 0; i < n32; i++) { q = off + 4 * i; B[q] = X[i]; B[q+1] = X[i] >>> 8; B[q+2] = X[i] >>> 16; B[q+3] = X[i] >>> 24; }
    }
    return pbkdf2(password, B, dkLen);
  }
  return { derive: derive, sha256: sha256 };
})();
if (typeof module !== "undefined") module.exports = Scrypt;
