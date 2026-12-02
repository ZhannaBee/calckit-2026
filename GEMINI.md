# Project: CalcKit 2026 — Self-Sustaining Niche Calculator Factory

## Fixed Production URLs (절대 변경 금지)
- **Canonical Production Domain:** `https://calckit-2026.dlgnsdlf.workers.dev`
- **Gumroad Etsy Template URL:** `https://9413612092659.gumroad.com/l/ecjre`
- **Hard Rule:** `sitemap.xml`, `robots.txt`, `<link rel="canonical">`, OG 태그 등 모든 URL에는 반드시 `https://calckit-2026.dlgnsdlf.workers.dev`만 사용한다. 다른 임시 도메인(예: `crimson-firefly-9d4b`, `YOUR-SITE.pages.dev` 등)을 절대 생성하거나 치환하지 말 것.

## Mission
`niche_keywords_ranked.csv`의 상위 키워드를 기반으로 정적 SEO 웹도구 페이지를
자동 생성·검증·배포하고, Search Console 성과가 좋은 승자 클러스터를 다국어·파생 도구로 확장한다.

## Folder & Routing Rules
- 모든 신규 도구는 `/<slug>/index.html` 단일 정적 HTML로 생성한다.
- 새 도구를 추가할 때마다 반드시 아래 2곳을 함께 갱신한다:
  1. 루트 `index.html`의 도구 카드 목록
  2. `sitemap.xml`의 `<url>` 엔트리 (반드시 `https://calckit-2026.dlgnsdlf.workers.dev/<slug>/` 형식)
- 모든 페이지 `<head>`에는 고유 `<title>`, `<meta name="description">`, `SoftwareApplication` + `FAQPage` JSON-LD를 포함한다.
- Etsy 계열 페이지의 하단 CTA에는 반드시 `https://9413612092659.gumroad.com/l/ecjre`를 유지하고, JS 코드(CSV 다운로드 등)를 절대 건드리지 않는다.

## Pre-Commit Verification
- 커밋·보고 전 반드시 `grep`으로 `sitemap.xml`과 `robots.txt` 안에 `calckit-2026.dlgnsdlf.workers.dev` 외의 다른 도메인이 섞여 있지 않은지 확인한다.
