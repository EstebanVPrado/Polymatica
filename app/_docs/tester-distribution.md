# Tester distribution

Polymatica can go to a small tester group without an Apple Developer ID. Build an unsigned macOS DMG with certificate discovery turned off (`CSC_IDENTITY_AUTO_DISCOVERY=false npm run build && npx electron-builder --mac dmg`, or `"identity": null` under the electron-builder `mac` config). `electron:pack` is not that build: it passes `--dir` and stops at an unpacked `.app`. Ship a universal DMG, or a DMG built for the same chip the testers use. Host the file on a GitHub Release and send testers the link. Leave auto-update off until the app is signed and notarized; each new download is installed by hand.

macOS quarantines browser downloads. An unsigned app with that flag is reported as damaged or blocked, and there is no free substitute for a Developer ID plus notarization. After dragging Polymatica to Applications, a tester runs `xattr -cr /Applications/Polymatica.app` and then opens it. That removes the quarantine flag for that copy. The same command fixes a copy that was already blocked. Testers should not turn Gatekeeper off.

This path is for people who can follow that step. A public download needs a paid Apple Developer account, a Developer ID Application certificate, hardened runtime, and a stapled notarization ticket. The release host can stay the same when that lands.
