# Changelog

All notable changes to this project are recorded here, one entry per release. Versions follow [Semantic Versioning](https://semver.org): fixes are patch releases and new features are minor releases. While the version is 0.x, breaking changes bump the minor version and are marked **Breaking:**. How releases are made is described in [RELEASING.md](RELEASING.md).

## [0.1.1](https://github.com/afshinhaghighat/headless-storefront-switchboard/releases/tag/v0.1.1) - 2026-12-11

### Fixes and improvements

- Demo: refreshed color palette and typography (Poppins headings), with retaken screenshots ([#9](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/9)) ([#10](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/10))

## [0.1.0](https://github.com/afshinhaghighat/headless-storefront-switchboard/releases/tag/v0.1.0) - 2026-12-04

First release. Recorded after the fact from the merged pull requests.

### Added

- Provider-neutral commerce contract: products, variants, carts, money, stock and errors as Zod schemas and TypeScript types ([#1](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/1))
- Ledger (GraphQL-style) and Parcel (REST-style) fixture backends on MSW, generated from one seeded catalog, with fault flags for stock races, outages, bad payloads and latency ([#2](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/2))
- Ledger and Parcel adapters that validate, map and re-validate each payload, checked by one shared contract suite ([#3](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/3))
- Next.js storefront with the provider switchboard and the Wire tap panel ([#4](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/4))
- How it works and case study pages ([#5](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/5))
- One Playwright shopping flow that passes against both providers ([#6](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/6))
- CI and GitHub Pages deploy ([#7](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/7))
- README, contract reference, case study and screenshots ([#8](https://github.com/afshinhaghighat/headless-storefront-switchboard/pull/8))
