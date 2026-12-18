# Security policy

Sesterix handles personal banking data, so security reports are welcome and taken seriously.

## Supported versions

Only the latest release receives security fixes (Windows app, Docker image `aschefr/sesterix:latest`, Android app). Please update before reporting.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

- Preferred: use GitHub's private reporting — *Security* tab of this repository → *Report a vulnerability*.
- Or write to **contact@amify-studio.fr** with "Sesterix security" in the subject.

Include what you can: affected version and platform (Windows, Docker, Android), steps to reproduce, and the impact you expect. Use invented data only — never send real bank details, statements or credentials.

## What to expect

- Acknowledgement within 7 days.
- A first assessment, and a fix date if the issue is confirmed, within 30 days.
- Credit in the release notes if you wish.

Sesterix is a free, open-source project maintained on a best-effort basis; there is no bug bounty.

## Scope notes

- The Docker image has no login by default: it is meant for a home network. Set `SESTERIX_PASSWORD` and a profile PIN before exposing it anywhere else.
- Bank synchronisation is read-only: Sesterix never initiates payments.
