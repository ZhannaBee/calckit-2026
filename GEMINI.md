# Project: CalcKit 2026 — Self-Sustaining Niche Calculator Factory

## Mission
`niche_keywords_ranked.csv`의 상위 키워드를 기반으로 정적 SEO 웹도구 페이지를
자동 생성·검증·배포하고, Search Console 성과가 좋은 승자 클러스터를 다국어·파생 도구로 확장한다.

## Folder & Routing Rules
- 모든 신규 도구는 `/<slug>/index.html` 단일 정적 HTML로 생성한다 (Cloudflare Pages 0원 호스팅).
- 새 도구를 추가할 때마다 반드시 아래 2곳을 함께 갱신한다:
  1. 루트 `index.html`의 도구 카드 목록
  2. `sitemap.xml`의 `<url>` 엔트리
- 모든 페이지 `<head>`에는 고유 `<title>`, `<meta name="description">`, `SoftwareApplication` JSON-LD를 포함한다.

## Monetization & Token Self-Sustaining Rules
- 광고(AdSense) 승인 전까지 각 도구 하단에 관련 제휴 링크 또는 디지털 시트 템플릿(Gumroad) CTA를 1개만 깔끔하게 배치한다.
- 수익이 발생하면 20%를 LLM 토큰 예산 풀에 적립해, Search Console 노출 상위 20% 도구의 국가별·언어별 파생 페이지 생성에 재투자한다.
