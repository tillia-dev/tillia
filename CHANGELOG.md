# Changelog

## [0.7.0](https://github.com/tillia-dev/tillia/compare/v0.6.0...v0.7.0) (2027-01-02)


### Features

* Add a daily update check and feedback links ([#26](https://github.com/tillia-dev/tillia/issues/26)) ([2291ae7](https://github.com/tillia-dev/tillia/commit/2291ae7b0e961047ee5fabc0c361e78cc5378f2f))
* **i18n:** British English and French ([#27](https://github.com/tillia-dev/tillia/issues/27)) ([7220280](https://github.com/tillia-dev/tillia/commit/7220280e4fb3e4a5ed2c47a08a505739d28fb875))
* **i18n:** European Portuguese ([#31](https://github.com/tillia-dev/tillia/issues/31)) ([2914dea](https://github.com/tillia-dev/tillia/commit/2914deaac1ca07833025eca5e631cbdd50a64105))
* **i18n:** German ([#32](https://github.com/tillia-dev/tillia/issues/32)) ([b9dfd93](https://github.com/tillia-dev/tillia/commit/b9dfd93bf4992cc80bb4ad6fb6a8b3db394cfecc))
* **i18n:** Italian ([#33](https://github.com/tillia-dev/tillia/issues/33)) ([81148dc](https://github.com/tillia-dev/tillia/commit/81148dc6a72b566fe588ebef0093ec57240452de))
* **i18n:** Spanish ([#30](https://github.com/tillia-dev/tillia/issues/30)) ([a591c6c](https://github.com/tillia-dev/tillia/commit/a591c6c48dac4a1f6e90cd22d4bc30e560f4b523))

## [0.6.0](https://github.com/tillia-dev/tillia/compare/v0.5.1...v0.6.0) (2026-12-23)


### Features

* **web:** Restyle the app and add an experimental new design ([#21](https://github.com/tillia-dev/tillia/issues/21)) ([c03ad2a](https://github.com/tillia-dev/tillia/commit/c03ad2ab5009e551b7e148f4710c05ff4c1df799))

## [0.5.1](https://github.com/tillia-dev/tillia/compare/v0.5.0...v0.5.1) (2026-12-23)


### Bug Fixes

* **withings:** Use the stored access token until it nearly expires ([#19](https://github.com/tillia-dev/tillia/issues/19)) ([7d8a2f4](https://github.com/tillia-dev/tillia/commit/7d8a2f4fbabb914a40a7bb3d3fd6d28f956ed214))

## [0.5.0](https://github.com/tillia-dev/tillia/compare/v0.4.0...v0.5.0) (2026-12-22)


### Features

* Sync every Garmin sport and chart fitness, fatigue and form ([#15](https://github.com/tillia-dev/tillia/issues/15)) ([bc5ba73](https://github.com/tillia-dev/tillia/commit/bc5ba73d62990c16fd77b7cf60a26917aa3fd43e))
* Tell members when a sync keeps failing ([#17](https://github.com/tillia-dev/tillia/issues/17)) ([2dddeb4](https://github.com/tillia-dev/tillia/commit/2dddeb4647525d46173649f5b23ff036ac86e995))
* **web:** Offline banner and a robots.txt that keeps crawlers out ([#13](https://github.com/tillia-dev/tillia/issues/13)) ([498eb31](https://github.com/tillia-dev/tillia/commit/498eb317a8bba5e0ef2caf0c203a19a95f6a4fa3))
* **web:** Show the version at the foot of the sign-in screen ([#12](https://github.com/tillia-dev/tillia/issues/12)) ([31cba64](https://github.com/tillia-dev/tillia/commit/31cba64fa7d6085d53a9b741b0442de3583ba56f))


### Bug Fixes

* Remove, reconnect and recover Garmin and Withings connections ([#16](https://github.com/tillia-dev/tillia/issues/16)) ([6574832](https://github.com/tillia-dev/tillia/commit/6574832ced4cb1e3fb531a605c428e32fb062768))

## [0.4.0](https://github.com/tillia-dev/tillia/compare/v0.3.0...v0.4.0) (2026-12-21)


### Features

* **web:** Settings dialog on desktop, MCP address in Access ([#10](https://github.com/tillia-dev/tillia/issues/10)) ([d789d5c](https://github.com/tillia-dev/tillia/commit/d789d5c7cf21ead3ca2f6d8bc115b827c9339fff))

## [0.3.0](https://github.com/tillia-dev/tillia/compare/v0.2.0...v0.3.0) (2026-12-21)


### Features

* Walk-back history import for Garmin and Withings, and a Settings redesign ([#9](https://github.com/tillia-dev/tillia/issues/9)) ([5a3e4a3](https://github.com/tillia-dev/tillia/commit/5a3e4a359b6b7c16ec8f0065bd39c3cf91682fee))
* **web:** Full-colour mark and serif name in the sidebar ([#6](https://github.com/tillia-dev/tillia/issues/6)) ([1b6f262](https://github.com/tillia-dev/tillia/commit/1b6f262f090700b9059e0c29252f525205cb3371))


### Bug Fixes

* **web:** Group activities by month name, without column headings ([#8](https://github.com/tillia-dev/tillia/issues/8)) ([d4bf42e](https://github.com/tillia-dev/tillia/commit/d4bf42e781d0f5e08155d325146214e6b3d97c8b))

## [0.2.0](https://github.com/tillia-dev/tillia/compare/v0.1.0...v0.2.0) (2026-12-20)


### ⚠ BREAKING CHANGES

* **mcp:** MCP tool names changed (body_metrics, recovery, cycle_overview, health_flags, get_document_text, lab_results, sync_status).

### Features

* **api:** Generate an API reference from the routes, with one auth guard ([60805a3](https://github.com/tillia-dev/tillia/commit/60805a3dfedf1be6db843dc2111dee27020caa31))
* **api:** Generate an API reference from the routes, with one auth guard ([22c1641](https://github.com/tillia-dev/tillia/commit/22c1641f6dc07f1904e41e7d042f874c3a4bf8aa))
* **auth:** Browser sessions last 30 minutes, set by TILLIA_SESSION_TTL ([8a1d867](https://github.com/tillia-dev/tillia/commit/8a1d867875b1e1052356ada4bf6cf62df9aabff3))
* **auth:** Start new accounts with a first name from the email ([cf3425c](https://github.com/tillia-dev/tillia/commit/cf3425c7bed913316e6ce8215de7b398c5436b51))
* **brand:** New Tillia mark everywhere, and a complete PWA manifest ([#3](https://github.com/tillia-dev/tillia/issues/3)) ([41d3520](https://github.com/tillia-dev/tillia/commit/41d3520eaf355d6cd0b22dc597e5c6cdb53ffc21))
* **mcp:** Serve MCP 2026-07-28 with annotated, structured, verb_noun tools ([c1b2997](https://github.com/tillia-dev/tillia/commit/c1b2997ddb75704b0500867bc8dd8cec11a42bf4))
* **web:** Rework Exercise into an overview and a filterable list ([#5](https://github.com/tillia-dev/tillia/issues/5)) ([adb36c8](https://github.com/tillia-dev/tillia/commit/adb36c8d6d3c88ed6a6a198d61815708a7ea3f5a))

## 0.1.0 (2026-12-20)


### Features

* Tillia, self-hosted health data ([2b18343](https://github.com/tillia-dev/tillia/commit/2b1834395baabb7052aeb407f4dd2f43d8976c10))
