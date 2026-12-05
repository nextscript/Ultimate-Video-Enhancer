# UVE Manager 1.1.3 – Changelog

Baseline: v1.1.2. Security fix for the built-in app updater.

## Fixed

- **The app updater started a downloaded installer without verifying it.** *Update now* downloaded the setup /
  portable EXE from the GitHub release and launched it immediately. It is now checked first, like in UVE Player:
  - the expected SHA-256 is taken from the release's `SHA256SUMS.txt` (published by the release workflow) and, when
    GitHub reports a digest for the asset, both must agree;
  - the download is hashed and **discarded on any mismatch** – nothing is saved, nothing is started;
  - a release without `SHA256SUMS.txt` or without an entry for the installer is not installed (the release page
    remains the manual way);
  - the installer is written to a fresh temp file and hashed again right before it is started;
  - the portable copy is only saved next to the app after the same check.
