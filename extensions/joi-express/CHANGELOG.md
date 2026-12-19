# Change Log - @nodearch/joi-express

This log was last generated on Sat, 19 Dec 2026 01:59:56 GMT and should not be manually modified.

## 2.0.0
Sat, 19 Dec 2026 01:59:56 GMT

### Breaking changes

- BREAKING: unknown keys in body, query and params are now stripped by default (stripUnknown: { objects: true }) so undeclared fields never reach controllers; opt out per schema with .unknown(true) or globally with joiOptions.stripUnknown: false. Only request parts present in the schema are validated and written back, and validated headers are merged onto the original headers instead of replacing them

## 1.1.2
Sun, 26 Jan 2025 23:38:48 GMT

### Patches

- update per deps

## 1.1.1
Sun, 26 Jan 2025 23:04:20 GMT

### Patches

- update dependencies

## 1.1.0
Sun, 26 Jan 2025 18:58:03 GMT

### Minor changes

- update pkgs

## 1.0.11
Wed, 12 Jun 2024 10:11:29 GMT

### Patches

- update perr deps

## 1.0.10
Wed, 12 Jun 2024 10:05:16 GMT

### Patches

- update peer dep

## 1.0.9
Wed, 08 May 2024 14:12:12 GMT

### Patches

- Fix peer deps

## 1.0.8
Wed, 08 May 2024 10:28:22 GMT

### Patches

- Fix peer deps

## 1.0.7
Wed, 27 Mar 2024 19:38:53 GMT

### Patches

- Add Extension Provide Interface

## 1.0.6
Wed, 27 Mar 2024 14:13:04 GMT

### Patches

-  peer deps fix

## 1.0.5
Wed, 27 Dec 2023 16:22:14 GMT

### Patches

- update peers

## 1.0.4
Wed, 27 Dec 2023 14:09:55 GMT

### Patches

- update core peer dep

## 1.0.3
Thu, 26 Oct 2023 11:12:47 GMT

### Patches

- Fix Express Openapi Query Params

## 1.0.2
Sun, 15 Oct 2023 22:33:54 GMT

### Patches

- Add ncu command and deps updates

## 1.0.1
Sun, 15 Oct 2023 19:42:51 GMT

### Patches

- fix peer dependencies

## 1.0.0
Thu, 05 Oct 2023 19:43:23 GMT

### Breaking changes

- v2

