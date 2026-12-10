# Security policy

## Supported versions

The site is static and deployed from `main`; only the latest `main` is
supported.

## Reporting a vulnerability

Please do **not** open a public issue for a security problem. Use GitHub's
private reporting:

- Go to the repository's **Security** tab and choose **Report a vulnerability**
  (GitHub Security Advisories), or
- Contact the owner directly through GitHub.

Include: what you found, how to reproduce it, affected file/line, and impact.
You will get an acknowledgement when the report is seen, and credit in the fix
if you want it.

## Scope

In scope: cross-site scripting or HTML injection in the demos, unsafe handling
of user input, secrets committed by mistake, malicious dependencies (there are
none at runtime), and content that could mislead in a harmful way.

Out of scope: the accuracy limits inherent to any educational simplification
(please open a normal issue instead), missing headers on a static host, and
attacks that require the user to run modified code locally.

## What to expect

This is a small educational project maintained on a best-effort basis. Fixes
for valid reports are prioritized over feature work.
