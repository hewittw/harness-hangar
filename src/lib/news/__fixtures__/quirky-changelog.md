# Changelog

Intro paragraph that is not part of any release.

<!-- a hidden note
   that spans lines -->

## [3.0.0] - 2026-11-20

### Added

- Added **bold** support and `inline code` with a [docs link](https://docs.example.com/a_(b) "Title")
  that wraps onto a second line
  - Nested bullet with ``code with ` backtick`` inside
    * Third level with a [bad link](javascript:alert(1))
      - Fourth level gets flattened
* Star bullet with an <https://example.com/auto> autolink and <b>raw html</b>
1. Numbered item with an http link [plain](http://insecure.example.com)
- Fixes for snake_case_names and `temp_*` globs stay intact; see anthropics/claude-code#12345
- Escaped \*stars\* and an image ![alt text](https://example.com/x.png)

### Fixed

- Fixed a bug

```bash
- this is inside a code fence and must be ignored
## 9.9.9 neither is this
```

A loose paragraph after the list.

## v2.5.0 (2026-10-01)

	- Tab-indented bullet

## 2.4.1

## 2024-01-01

- This heading is only a date, so it is not a release

## 2.4.0
- Unclosed `code span stays as text
- Unclosed [link text](https://example.com
-
- Last bullet
