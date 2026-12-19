# Change Log - @nodearch/keycloak

This log was last generated on Sat, 19 Dec 2026 02:13:59 GMT and should not be manually modified.

## 3.0.0
Sat, 19 Dec 2026 02:13:59 GMT

### Breaking changes

- BREAKING: tokens must now be issued for your client: accepted only when "aud" contains or "azp" equals the configured "audience" (new option: a client id or list), which defaults to "clientId". Startup fails if neither is set; use audience: "*" to accept any client. Also: reject tokens whose iss realm differs from the verifying realm, cache and rate-limit JWKS clients per realm, keep RS256 pinned when jwtVerify omits algorithms, upgrade axios to ^1.22.0

## 2.1.2
Sun, 26 Jan 2025 23:38:48 GMT

### Patches

- update per deps

## 2.1.1
Sun, 26 Jan 2025 23:04:20 GMT

### Patches

- update dependencies

## 2.1.0
Sun, 26 Jan 2025 18:58:03 GMT

### Minor changes

- update pkgs

## 2.0.5
Wed, 08 May 2024 10:28:22 GMT

### Patches

- Fix peer deps

## 2.0.4
Wed, 27 Mar 2024 14:13:04 GMT

### Patches

-  peer deps fix

## 2.0.3
Thu, 11 Jan 2024 18:56:32 GMT

### Patches

- remove /auth prefix from domain

## 2.0.2
Wed, 27 Dec 2023 16:22:14 GMT

### Patches

- update peers

## 2.0.1
Wed, 27 Dec 2023 14:09:55 GMT

### Patches

- update core peer dep

## 2.0.0
Mon, 23 Oct 2023 17:06:39 GMT

### Breaking changes

- migrating to core v2

