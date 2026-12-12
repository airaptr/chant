Check scrypt.js against a reference implementation on a Mac (uses the built-in JavaScript engine):

    osascript -l JavaScript tests/check_scrypt.js "$PWD/scrypt.js"

Compare its three lines with Python's `cryptography` (sha256("abc"), the RFC 7914 vector, and N=2^17/r=8/p=1).
