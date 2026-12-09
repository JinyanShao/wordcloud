# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-09

### Added
- Interactive radial French lexical graph (`9,067` rendered nodes, `9,187` formal relations, single connected component) built from FLELex, Lexique 4, Démonette 2, DBnary/Wiktionnaire, CFDICT, and RL-fr.
- Focused word constellation view with color-coded formal relations and 160 bilingual (`FR / 中文`) nuance explanations.
- Inflected-form search (`Lexique 4`), native French pronunciation playback with iOS Safari gesture-safe prefetch, interactive text reader with elision breakdown, and local `ts-fsrs` spaced repetition with JSON backup/merge.
- Pure French (`?lang=fr`) and Chinese–French (`中文–法语`) bilingual UI modes with `?word=` deep links.
- 64-shard lazy loading for Wiktionnaire definitions, inflected forms, and lexical metadata.
- Automated runtime validation, `bun test` + `unittest` unit tests, multi-viewport Playwright + `axe-core` acceptance checks, and GitHub Pages deployment via GitHub Actions.
