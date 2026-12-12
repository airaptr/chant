# chant

Practice the summon chant on your airaptr vault card. Scan the card's QR code; this page says the seven words
aloud, you say them back, and it proves they work by actually unlocking the card's key on your phone.

- **Nothing leaves the phone.** The card's details are in the link after `#`, which browsers never send to a server, and the page removes them from the address bar as soon as it opens. The page loads no other site, has no tracking, and its Content-Security-Policy blocks every network request.
- **Speaking the chant** uses the phone's own voice. **Saying it back** is typed by default. The optional "Say it aloud" button uses the browser's speech recognition, which on iPhone may send the audio to Apple.
- **The check mark is real.** It's an scrypt (N=2^17, r=8, p=1) + AES-256-GCM decryption of the locked key, run in `scrypt.js` (plain JavaScript, checked against the reference implementation) and WebCrypto.

The card and the vault are in [airaptr/vault](https://github.com/airaptr/vault) (private).
