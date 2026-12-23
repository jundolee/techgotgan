# 테크곳간 사용 확대 전략

이 문서는 테크곳간의 사용 확대를 위해 마케팅과 기술 변경을 함께 설계하고 실행하는 작업 기준이다.
현재 제품은 여러 테크 블로그의 새 글을 공통 피드로 모아 보여주고, 검색·주제 탐색·읽음·즐겨찾기·RSS를
제공한다. 사용자별 소스 설정처럼 제품 모델을 바꾸는 결정은 별도 제품 선택으로 남긴다.

2026년 10월의 채널 우선순위와 14일 실행 계획은 [`docs/traffic-acquisition-plan.md`](traffic-acquisition-plan.md)에 기록했다.

## 현재 제품 구조가 growth 전략에 미치는 제약

- 글 목록(`/`)은 **모두에게 동일한 단일 큐레이션 피드**다. `sources`(구독 블로그 목록)는 관리자 1명만
  등록/삭제할 수 있고(`/sources`, 관리자 게이트), 로그인해도 자기만의 블로그 목록을 만들 수는 없다.
  로그인하면 읽음/즐겨찾기를 계정에 저장한다.
- 클릭하면 원문(외부 사이트)으로 이동한다. 자체 블로그 글 전문을 제공하지 않으므로, 색인 가능성은 검색어별
  검색 결과 페이지가 아니라 제목·요약·주제·발행처·주간 아카이브에 의존한다. 이 페이지들은 유입 경로가 될
  수 있지만, 얇은 목록만 늘리면 차별성이나 검색 성과가 보장되지는 않는다.
- 사용 확대는 우선 세 가지를 묶어 진행한다:
  1. 이름과 첫 화면에서 "여러 테크 블로그 글을 모아 찾고 이어 읽는 서비스"라는 약속을 분명히 한다.
  2. 검색을 전체 수집 글에 적용하고, 글이 실제로 있는 주제·블로그 페이지만 색인 대상으로 둔다.
  3. 원문 클릭과 검색 성공·실패를 측정해 어떤 글과 주제가 재방문을 만드는지 확인한다.

멀티테넌시(사용자별 소스 목록)로 가는 옵션도 있지만 이건 스키마/쿼리 전면 재설계급 작업이라 별도로
논의하고 결정할 사안으로 남겨둔다(아래 "보류" 참고).

## 실행 항목

| 항목 | 상태 | 파일 |
|---|---|---|
| 자체 RSS 피드(`/feed.xml`) 공개 — 남들이 자기 리더로 이 큐레이션을 구독 | 완료 | `src/app/feed.xml/route.ts`, `src/app/layout.tsx`(alternate 링크) |
| 헤더에 RSS 구독 링크 노출 | 완료 | `src/components/page-header.tsx` |
| 처음 온 방문자용 한 줄 소개 + 로그인 가치 설명 | 완료 | `src/app/page.tsx` |
| "블로그 추천하기" 공개 제안 폼 — 소스 등록 권한은 안 열되, 추천은 누구나 | 완료 | `src/app/suggest/*`, `src/lib/data/source-suggestions.ts`, `supabase/migrations/0010_source_suggestions.sql` |
| 관리자가 추천 목록을 `/sources`에서 검토/처리 | 완료 | `src/app/sources/page.tsx`, `src/app/sources/actions.ts` |
| `/suggest` sitemap 처리 | 제외 | `noindex` 페이지이므로 sitemap에서 제외 (`src/app/suggest/page.tsx`, `src/app/sitemap.ts`) |
| 이메일 일일 다이제스트 (로드맵에 이미 있던 항목 — 재방문·공유를 유도하는 가장 강한 레버) | 보류 | 발신 인프라(Resend 등) 결정 필요, 별도 작업으로 진행 권장 |
| 검색 메타데이터·canonical·WebSite/Organization 구조화 데이터 보강, `/suggest` noindex | 완료 | `src/app/layout.tsx`, `src/app/suggest/page.tsx` |
| 브랜드와 첫 화면을 실제 기능에 맞춤 | 완료(코드) | `src/app/seo.ts`, `src/app/page.tsx`, `src/components/brand-link.tsx` |
| OG 이미지(사이트 대표 이미지) 생성 — 카톡/슬랙 공유 시 미리보기 품질 | 완료 | `src/app/opengraph-image.tsx` |
| 검색 결과를 제목·요약·태그의 전체 아카이브 검색으로 맞춤 | 완료(코드) | `supabase/migrations/0013_tokenized_article_search.sql`, `src/components/article-list.tsx` |
| 카테고리 허브를 최신 200건 제한에서 분리하고 빈 주제를 색인 제외 | 완료(코드) | `supabase/migrations/0014_public_hub_queries.sql`, `src/app/topics/*` |
| 공개 블로그 목록과 블로그별 최신 글 허브 | 완료 | `src/app/blogs/*`, `src/lib/data/public-hubs.ts` |
| 주간 테크 큐레이션 아카이브 | 완료 | `src/app/digest/*`, `src/lib/data/weekly-digests.ts` |
| 주제·블로그·주간 아카이브를 포함하는 동적 sitemap | 완료 | `src/app/sitemap.ts` |
| sitemap의 최근 변경 페이지를 IndexNow로 알림 | 완료(초기 제출 접수, 색인 미확인) | `src/app/api/cron/indexnow/route.ts`, `src/app/sitemap.ts`, `public/fd1d51764a2688b02f4bba3f877b76ad.txt`, `vercel.json` |

## 현재 적용·배포 상태

### 2026-10-29 검색 노출 기준선 재확인

- Search Console `sc-domain:techgotgan.co.kr`의 웹 검색결과 보고서(2026-10-20~26, 최종 업데이트 약 4시간 전)는 클릭 1회, 노출 66회, 평균 CTR 1.5%, 평균 게재순위 8.2를 표시했다. 표에 노출된 검색어는 `토스테크` 2회, `ly tech blog` 2회, `toss tech blog`·`컬리 기술블로그`·`myrealtrip` 각 1회였다. 검색어 표는 상위 5개만 보였으므로 이를 전체 검색어 목록으로 해석하지 않는다.
- PR #101은 2026-10-29에 squash merge (`eab7e9c7827f85bbbd81635ed1bff9e8ce1a5c13`)됐다. Production에서 무쿠키 Google/Naver 크롤러 User-Agent의 `techgotgan.vercel.app/topics/frontend?utm_source=canonical-check` 요청이 query를 보존한 308로 `www.techgotgan.co.kr/topics/frontend?utm_source=canonical-check`에 전달됐다. `/api/no-route`는 404로 남아 Proxy에서 제외됐고, canonical 호스트의 `/robots.txt`와 `/sitemap.xml`은 각각 200이다. 기존 세션/ OAuth 쿠키는 로컬 Proxy 실행으로 기존 호스트에 유지되는 것을 검증했으며 Production 로그인 사용자 전환은 별도 E2E로 확인하지 않았다.
- 2026-10-29 공개 웹 검색 도구의 `site:` 질의에서는 홈페이지, `/topics/ai_ml`, `/topics/frontend`, 토스 블로그 허브와 요즘IT 허브가 결과로 반환됐다. 검색 제공자가 Google인지 Naver인지 구분되지 않는 결과이므로 Search Console 지표나 Naver 색인 상태와 같은 근거로 취급하지 않는다. 요즘IT 결과 제목은 아직 Production의 `요즘IT » 피드 최신 글`을 표시해 PR #101 배포 전 상태와 일치했다.
- 2026-10-29 네이버 공개 검색에서 `site:techgotgan.co.kr`은 결과가 없었고, `테크곳간` 검색 결과에도 자사 도메인 페이지가 보이지 않았다. Yeti 사용자 에이전트로 프로덕션 홈·주제 허브·`robots.txt`·sitemap을 조회했을 때 모두 HTTP 200이고, robots 규칙은 사이트 전체를 허용하고 있었다. 따라서 확인한 범위에서는 크롤링 접근 차단 증거가 없다. 네이버 공식 가이드는 사이트 등록이 웹 검색 포함의 필수 조건은 아니라고 설명하지만, 소유확인을 완료해야 수집·색인·노출 리포트를 볼 수 있다.
- 네이버 Search Advisor 로그인·약관 동의 후 `https://www.techgotgan.co.kr`의 사이트 소유확인을 완료했다. Search Advisor 발급 메타태그를 PR #104로 Production 홈 `<head>`에 반영하고, 등록 후 소유확인 화면에서 수동 CAPTCHA를 완료했다. `/sitemap.xml` 제출이 2026-10-29 16:07 KST에 제출된 사이트맵 목록에 등록됐다. 16:10~16:11 KST에는 `/topics/frontend`, `/topics/ai_ml`, `/`, `/blogs/요즘IT-피드-yozm-wishket-com`의 웹 페이지 수집 요청이 접수됐다. 다음 날인 2026-10-30 `site:www.techgotgan.co.kr` 공개 검색에는 여전히 자사 결과가 없었고, 새 사이트의 Search Advisor 요약 리포트도 비어 있었다. 접수는 실제 수집·색인 증거가 아니며, RSS 제출은 별도 CAPTCHA가 다시 나타나 완료하지 않았다.
- 같은 기간 페이지별로는 `/blogs/요즘IT-피드-yozm-wishket-com`이 25회 노출·클릭 0회로 가장 많았다. 공개 원본 HTML을 확인하니 제목과 이름에 원시 피드 표기인 `요즘IT » 피드`가 노출되고 있었다. 공개 이름을 `요즘IT`로 정리하고 제목을 `요즘IT 최신 글 모아보기`로, 설명을 최신 IT·개발 글 모음으로 명확히 했다. 병합 후 Production에서 title, description, canonical, Open Graph title, H1, CollectionPage와 BreadcrumbList 구조화 데이터가 새 값으로 렌더링되는 것을 확인했다. Google 검색결과의 재수집·스니펫 갱신 여부는 아직 확인되지 않았다.
- 같은 기간 `/blogs` 목록은 8회 노출·클릭 0회였다. Production HTML의 기존 제목 `구독 테크 블로그`를 실제 목록인 기업·개발자 기술 블로그 모음으로 구체화하고, `<title>`, description, canonical, Open Graph/Twitter 제목·설명, H1, CollectionPage/ItemList 이름을 일관되게 맞췄다. 2026-10-30 Production에서 해당 값이 렌더링되는 것을 확인했다. Search Console 실적은 2026-10-20~26 기간이라 변경 후 노출·클릭 효과는 아직 판단할 수 없다.
- 같은 Search Console 개요에서 색인 페이지 21개, 미색인 페이지 1,047개를 확인했다. 세부 사유는 `noindex` 999개, 404 2개, 발견됐으나 미색인 40개, 크롤링됐으나 미색인 6개다. `noindex`는 개별 기사 상세 등 기존 의도와 맞는 페이지가 포함되므로 색인 실패로 합산해 개선하지 않는다. 발견 후 미색인 40개를 전부 확인한 결과 sitemap에 포함된 블로그 허브 24개, 주간 아카이브 8개, 주제 허브 8개였고 모두 최종 크롤링 기록이 없었다. 최초 감지일은 2026-10-24다. 나머지 크롤링 후 미색인 6개는 `/digest/2026-W41`, `/opengraph-image`, 폰트 파일 3개, `/feed.xml`이었다.
- 제출 sitemap은 2026-10-27에 성공적으로 읽혔고 92개 URL을 발견했다. 프로덕션 `/robots.txt`와 `/sitemap.xml`은 2026-10-29 재확인에서 HTTP 200을 반환했으며, 실시간 sitemap에 최근 수집 시각이 반영된다.
- 2026-10-29 `/sitemap.xml`은 109개 URL을 반환했다. Googlebot User-Agent로 각 URL을 요청한 전체 점검에서 해당 109개 모두 HTTP 200, title·description·canonical 존재, URL과 canonical 일치, sitemap 내 `noindex` 없음, title·description 중복 없음이 확인됐다. 2026-10-30 최신 sitemap은 108개 URL을 반환했고, 추가된 `/blogs/노타-블로그-blog-nota-ai`는 HTTP 200·고유 metadata·canonical·`index,follow`를 반환했다. 동적 sitemap의 일별 URL 차이는 URL 집합을 비교해 원인을 확인하기 전까지 삭제나 색인 손실로 간주하지 않는다. 이러한 HTTP 점검은 실제 검색로봇 수집이나 색인 증거는 아니다.
- 2026-10-29 Search Console URL Inspection에서 `/topics/frontend`와 `/topics/ai_ml`의 라이브 테스트가 모두 색인 가능으로 통과했고 breadcrumb 구조화 데이터 항목도 각각 1개 유효했다. 두 URL에 색인 요청을 제출했고, 각각 우선 크롤링 대기열 접수 메시지를 확인했다. Google 색인·검색 결과 반영은 아직 확인되지 않았다.
- GA4 보고서(2026-10-01~28)는 활성 사용자 162명, 신규 사용자 159명을 표시했다. 첫 사용자 기본 채널 기준 Google 자연 검색 사용자는 2명이고, 세션 소스/매체 `google / organic`은 23세션이었다. `accounts.google.com / referral`도 82세션으로 잡혀 있어 전체 유입을 순수 잠재고객 규모로 해석하지 않는다.
- GA4 홈의 지난 7일(2026-10-22~28) 활성 사용자 97명은 기간 내 고유 사용자 수다. 별도 일별 활성 사용자 그래프의 선을 축에 맞춰 읽으면 일별 약 18, 19, 5, 5, 48, 22, 15명(평균 약 19명)으로 보인다. 값은 그래프 픽셀에서 반올림한 근삿값이며, 정확한 일별 표의 원자료는 아직 확보하지 못했다. 관측된 가장 높은 하루도 DAU 100 목표에 못 미친다.
- 현재 다음 단계는 Google 자연 검색 사용자를 늘릴 랜딩 개선을 계속하고, GA4에서 일별 활성 사용자 정확한 값을 추출해 기준선으로 고정하는 것이다. 2026-10-24 최초 감지된 공개 허브 40개의 크롤링 상태는 최소 1주가 지난 2026-10-31 이후 다시 확인한다. 캠페인 관찰 기간에는 다른 랜딩을 임의 변경하지 않고, 2026-11-12 03:26 UTC 이후 쿼리·랜딩별 노출과 클릭을 검토해 검색 수요가 확인된 허브부터 보강한다.

### 2026-10-30 IndexNow 배포 및 초기 제출

- 공개 웹 검색 도구에서 홈, `/topics`, 여러 주제 허브, `/digest`, 토스 기술 블로그 허브 등이 검색 결과로 확인됐다. 검색 제공자는 특정되지 않으므로 이를 Google Search Console 또는 네이버 색인 리포트로 간주하지 않는다.
- Production sitemap은 108개 URL을 반환했고, 그중 31개가 조회 시점 기준 최근 24시간 이내 `lastmod`가 갱신돼 있었다. `/robots.txt`는 크롤링을 허용하고 sitemap 경로를 알린다.
- PR #110 (`1fbb4db`)에서 IndexNow 공개 key 파일과 `CRON_SECRET`으로 보호되는 일일 cron을 배포했다. 매일 00:30 UTC에 sitemap을 읽고 같은 호스트의 최근 24시간 변경 URL만 IndexNow 글로벌 endpoint에 보낸다. sitemap은 전체 URL 목록으로 유지하고 IndexNow는 갱신 알림에만 쓴다. Vercel 공개 Production에서 key 파일은 HTTP 200, 인증 없는 cron 호출은 401을 반환했다.
- 2026-10-30 01:06 UTC에 최근 변경 URL 31개를 한 번 제출해 HTTP 202를 받았다. 이는 요청 접수 후 key 검증을 기다리는 응답이었다. [IndexNow FAQ](https://www.indexnow.org/faq)는 제출이 색인을 보장하지 않는다고 설명하며, [네이버 Search Advisor](https://searchadvisor.naver.com/guide/indexnow-about)도 신규·수정·삭제 페이지 알림 용도로 IndexNow를 지원한다.
- 추가 검토에서 `/topics` 목록은 카테고리별 글 수와 최신 글이 바뀌는데 sitemap에 `lastmod`가 없어 자동 제출 대상에서 빠지는 점을 확인했다. PR #112 (`a932577`)에서 가장 최근 공개 카테고리의 갱신 시각을 `/topics`의 `lastmod`로 반영했다. Production sitemap에서 `/topics`의 `lastmod`는 `2026-10-29T22:54:08Z`로 표시됐다.
- 2026-10-30 01:12 UTC에 이전 31개 목록에는 포함되지 않았던 `/topics`만 별도로 제출해 HTTP 200을 받았다. 이 응답은 key 검증을 통과하고 URL 제출 요청을 받았다는 뜻이다. 크롤링·색인은 별도 확인이 필요하며, 같은 시각대 네이버 `site:www.techgotgan.co.kr` 및 `테크곳간` 직접 검색에는 자사 도메인 결과가 없었다. 캠페인 48시간 점검은 2026-10-31 03:26 UTC 예정이다.
- `/careers/toss-frontend`도 sitemap에서 `lastmod`가 빠져 있었다. Production에서 HTTP 200, canonical 일치, `index,follow`를 확인했고 PR #94의 Production 배포가 2026-10-29 01:52:39 UTC에 완료된 기록을 확인했다. 2026-10-30에 이 URL만 IndexNow에 제출해 HTTP 200을 받았고, sitemap `lastmod`를 실제 최초 Production 배포 시각으로 맞췄다. 이 알림은 검색 색인 완료를 뜻하지 않는다.
- 이후 PR #116으로 `/topics/frontend`에 캠페인 가이드 내부 링크를 추가하고, PR #118로 가이드의 공유 메타데이터와 전용 이미지를 수정했다. 이에 맞춰 sitemap `lastmod`를 `/topics/frontend`는 `2026-10-30T01:37:00Z`, 가이드는 `2026-10-30T01:43:53Z`로 갱신하도록 보강했다. 현재 일일 IndexNow 작업이 2026-10-31 00:30 UTC에 정상 실행되면 두 URL이 최근 24시간 변경 목록에 포함될 예정이다. 크롤링·색인은 별도 확인한다.
- 2026-10-30 Yeti 사용자 에이전트로 Production sitemap의 108개 URL을 확인했다. 모두 HTTP 200, 최종 URL과 요청 URL 일치, canonical 존재 및 일치, robots meta와 `X-Robots-Tag`에 `noindex` 없음으로 확인됐다. 현재 sitemap URL의 직접 접근 차단 증거는 없지만, 이 점검만으로 실제 수집·색인을 입증하지는 않는다.
- 2026-10-30 Search Console 보고서(2026-10-20~27, 최종 업데이트 약 6시간 전)는 클릭 2회, 노출 91회, CTR 2.2%, 평균 게재순위 7.8을 표시했다. 페이지별로 요즘IT 25회·클릭 0, `/blogs` 24회·클릭 0, 토스 허브 9회·클릭 0이었다. 토스 허브 필터에서 보인 `토스테크`와 `toss tech blog`는 각 2회 노출·클릭 0회였다. 이 데이터는 10월 29일 Velog 캠페인 시작 전이며 최근 metadata 변경 전의 구간이다.
- 위 질의 신호에 맞춰 토스 허브 제목·H1·CollectionPage 이름에 `Toss Tech`를 명시하고, 설명에도 발행처 브랜드와 `toss.tech`를 함께 적었다. PR #121 Production 배포는 2026-10-30 02:03:59 UTC에 완료됐다. URL은 IndexNow에 HTTP 200으로 접수했고, sitemap `lastmod`도 이 배포 시각을 반영하도록 보강한다. 변경 후 Search Console 효과는 아직 관측하지 않았다.
- Search Console `/blogs` 페이지 보고서(2026-10-20~27)는 노출 24회, 클릭 0회, 평균 게재순위 8.5였다. 표에 노출된 검색어는 `라인페이`, `네이버페이`, `myrealtrip`으로 각 1회였다. 페이지가 기업 기술 블로그를 찾는 의도와 직접 맞도록 제목을 `기업 기술 블로그 모음 | 최신 IT·개발 글`로 바꾸고 H1·CollectionPage 이름에 함께 적용한다. 색인 상태에서 확인된 토스 허브와 프론트엔드 가이드는 이미 Google에 등록되어 있어 색인 요청을 반복하지 않는다. 변경의 검색 효과는 재수집 이후 다시 측정한다.
- 2026-10-30 Search Console URL Inspection에서 `/blogs`의 최근 크롤링은 11:43 KST이며 가져오기 성공, 색인 허용, 자체 canonical이었다. 크롤링된 HTML에는 새 제목 `기업 기술 블로그 모음 | 최신 IT·개발 글 | 테크곳간`과 설명이 있었다. 같은 날 공개 Google `site:` 검색은 여전히 이전 제목 `구독 테크 블로그 - 테크곳간`을 보여줬다. 페이지 fetch는 최신 상태이므로 제목을 더 바꾸지 않고 검색결과 갱신을 추적한다. sitemap은 2026-10-30에 성공적으로 다시 제출됐고 마지막 읽기도 10-30으로 갱신됐다(발견 108개).
- PR #126은 2026-10-30 02:50:15 UTC에 홈 설명 아래 `/blogs` 링크를 추가했고, PR #127은 같은 시각을 홈 URL의 sitemap `lastmod`로 반영했다. Production sitemap은 108개 URL, 제출 성공, 마지막 읽기 10월 30일을 표시한다. 홈 URL은 Googlebot에 색인 가능하고, 11:57 KST 크롤링 기록이 있으며, 12:03 KST 실제 URL 테스트에서 새 디렉터리 링크를 가져온 것이 확인됐다. Google SERP 제목은 아직 이전 문구였다. 11:58:37 KST 네이버 수집 요청 이력에 `/`가 등록됐고 홈 URL IndexNow 제출은 HTTP 200을 받았지만, 어느 쪽도 검색결과 갱신을 입증하지 않는다.
- 2026-10-30 GA4 홈의 지난 7일(2026-10-23~29)은 활성 사용자 92명, 신규 사용자 82명이었다. GA4 통계 카드가 10월 26일 하루 총 사용자 47명을 예측 범위(7~46)보다 높은 값으로 표시했다. 92명은 7일 고유 사용자 수이므로 DAU로 사용하지 않으며, 그래프에서 읽은 나머지 일별 값도 정확한 원자료로 간주하지 않는다.
- 같은 기간 Traffic Acquisition은 189세션, 참여 세션 104개(55.03%)였다. `google / organic`은 26세션 중 18개가 참여 세션(69.23%, 평균 40초), `okky / community`는 37세션 중 19개(51.35%, 평균 25초)였다. `accounts.google.com / referral`은 26세션, 참여 21개, 평균 6분 11초로 로그인 경유 가능성을 배제하지 않고 잠재 고객 유입과 분리해 본다. 전체 주요 이벤트는 0건이다.
- Naver Search Advisor의 등록 사이트에서 sitemap.xml 제출(2026-10-29 16:07 KST)을 확인했다. 요약 화면은 아직 노출·수집 리포트를 제공하지 않는다. 2026-10-30 11:20 KST 네이버 `site:www.techgotgan.co.kr` 검색에는 결과가 없었다. 같은 날 11:25:16 KST `/blogs`, 11:25:44 KST `/careers/toss-frontend` 수집 요청이 이력에 등록됐지만 이는 요청 접수이며 실제 크롤링·색인을 입증하지 않는다.
- Google의 요즘IT 허브 URL 검사(2026-10-30)는 URL이 색인되어 있고, 페이지 가져오기가 성공했으며, 색인 허용 및 자체 canonical이 확인됐다. 마지막 크롤링 날짜는 2026-10-22였다. Search Console 성과(2026-10-20~27)는 25회 노출, 클릭 0, 평균 게재순위 6.2였고 검색어 표에는 데이터가 없었다. 공개 Google 검색 결과 제목 `요즘IT » 피드 최신 글 - 테크곳간`은 현재 HTML 제목 `요즘IT 최신 글 모아보기 | 테크곳간`과 달랐다. 14일 캠페인 관찰이 끝나는 2026-11-12 03:26 UTC 이후에도 차이가 남으면 실제 쿼리를 확인한 뒤 제목을 보강한다.
- 2026-10-30 Search Console Links의 `Latest links` CSV에는 외부 링크 67개가 있었고, 67개 모두 `techgotgan.vercel.app`의 과거 페이지에서 왔다. 65개는 `/articles/<UUID>`, 1개는 `/terms`, 1개는 `/topics`였으며 마지막 크롤링 날짜는 2026-10-21 또는 22였다. 표본 `/articles/<UUID>` 경로의 현재 무쿠키 요청은 `www.techgotgan.co.kr/articles/<UUID>`로 308 이동한다. 따라서 이 67건은 과거 Vercel 별칭에서 온 링크로 보고, 독립 외부 도메인의 백링크 성과로 계산하지 않는다. Search Console Links 보고서는 Google이 시간 경과에 따라 찾은 링크를 포함하고 이미 사라진 링크도 남을 수 있다고 [공식 문서](https://support.google.com/webmasters/answer/9049606?hl=en)에서 안내한다.
- 2026-10-30 이후 Links 보고서 화면에는 외부 링크 0개, 내부 링크 2,145개가 표시됐고, `/blogs`는 16개 내부 링크 페이지를 보였다. 상세 표본은 홈과 15개 블로그 허브였다. Links 보고서 자체에는 기준일이 표시되지 않으므로 이를 새 링크 하나의 효과나 검색 노출 증가로 단정하지 않는다. 기존 CSV의 Vercel 원본 67개는 현재 요약 화면에서 더 이상 표시되지 않는다.
- GA4 세션 캠페인 보고서(2026-10-23~29)의 전체 14개 행에서 `career_guide_toss_frontend_velog_2026q4`는 보이지 않았다. 기존 `career_guide_toss_frontend`는 3세션·3참여였고, `techgotgan_2w_20261029`는 2세션·2참여, `two_week_acquisition_20261029`는 1세션·0참여였다. 새 Velog 글 게시(2026-10-29 03:26 UTC) 뒤 48시간이 채워지기 전 데이터이므로 캠페인 최종 판정으로 사용하지 않는다.

### 2026-11-11 Google 검색 노출 재확인

- 로그인된 Search Console 속성 `sc-domain:techgotgan.co.kr`에서 최신 제공 기간 2026-10-20~11-08을 확인했다. 전체 성과는 클릭 10회, 노출 271회, CTR 3.7%, 평균 게재순위 9.6이다. 데이터 종료일이 11월 8일이므로 11월 6일 배포 후 성과 구간은 3일뿐이다.
- 같은 기간 `기술 블로그`, `테크 블로그`, `기술블로그`, `테크블로그` 쿼리는 표에 나타나지 않았다. 확인된 관련 검색어는 `컬리 기술블로그` 2회 노출·평균 순위 20.0, `카카오뱅크 기술블로그` 1회·11.0, `토스 기술 블로그` 1회·16.0, `개발 블로그` 1회·23.0이며 모두 클릭 0회다. 이는 일반 용어 검색 유입이 아직 확인되지 않았고 노출 표본도 매우 작다는 뜻이다.
- `/blogs` 페이지 필터의 동일 기간 성과는 클릭 1회, 노출 61회, CTR 1.6%, 평균 게재순위 8.5였다. 쿼리 표에는 `개발 블로그` 1회 노출·평균 순위 23.0과 회사명 검색이 보였다. 기존 10월 말 기준과 다른 기간을 사용하므로 단순 증감률은 계산하지 않는다.
- 11월 10일 URL Inspection에서 `/blogs`는 Google에 등록되어 있었지만 마지막 크롤링이 10월 30일이었다. 11월 6일 metadata 변경 이후 내용을 다시 가져오도록 색인 요청을 보냈고 Google이 접수했다. 접수는 재크롤링이나 색인 갱신 완료가 아니다.
- 11월 10일 점검에서 `/topics`는 발견됨·미색인·크롤링 기록 없음으로 보였다. 11월 11일 최신 URL Inspection에서는 Google에 아직 알려지지 않은 URL로 표시됐고, URL 검사 화면에 이전 요청 대기 상태는 없었다. Production 응답과 실시간 테스트는 HTTP 200, 크롤링 허용, fetch 성공, 색인 허용, 사용자 선언 canonical 자체 URL을 반환했다. 이 확인 뒤 `/topics` 한 페이지의 색인 요청을 한 번 보냈고 Google은 우선순위 크롤링 대기열 접수를 확인했다. 접수는 크롤링이나 색인 완료가 아니다.
- 동일 검증에서 `/technologies`, `/technologies/react`, `/technologies/kubernetes`는 Search Console에 등록된 것으로 확인됐었다. 현재 우선순위는 `기술 블로그`/`테크 블로그` 등 비브랜드 쿼리 노출이 실제로 증가하는지 보는 것이며, 색인 요청 수락·sitemap 발견을 검색 순위나 유입 증가로 계산하지 않는다.
- 2026-11-11 Production에서 `/blogs`, `/cases`, `/topics`, `/technologies` 모두 HTTP 200과 자기 주소 canonical을 반환했다. `/blogs` 제목은 `기업 기술 블로그 모음 | 회사별 사례 찾기`로 갱신됐고, `/cases`에는 문제·해결·결과 및 원문 출처를 명시한 회사 사례가 공개되어 있다.
- 11월 11일 오전 URL Inspection에서 `/cases`는 발견됨·미색인으로 보였고 재수집 요청이 접수됐지만, **12:51:57 KST** 재확인에서는 Google에 등록됨, Googlebot 스마트폰 수집 성공, 색인 허용, 자체 canonical로 바뀌어 있었다. `/blogs`도 새 제목·설명 반영 뒤 **13:06:01 KST** Googlebot 스마트폰이 재수집했고, Google이 등록한 상태와 자체 canonical을 확인했다. 크롤링된 HTML에서 새 title·description·H1 및 `index, follow`가 확인됐다. 이 확인은 색인 여부를 입증하지만 검색 순위 상승은 입증하지 않는다.
- 11월 11일 Search Console 실시간 테스트는 13:33 KST에 `/topics`를 가져와 색인 가능·크롤링 허용·페이지 가져오기 성공·사용자 선언 canonical 자체 URL을 반환했다. 이후 색인 요청은 한 번 접수됐다. `/topics/backend`와 `/topics/devops`는 발견됨·미색인·크롤링 없음이었다. `/topics/mobile`은 URL Inspection에서 Google 미인지로 표시됐지만, Production sitemap에는 포함되어 있어 Search Console URL 검사와 sitemap 보고서가 일치하지 않았다.
- 같은 Search Console Performance 화면에서 최신 제공 기간은 여전히 2026-10-20~11-08이었고 마지막 업데이트는 확인 시점 약 3.5시간 전이었다. 전체 클릭 10, 노출 271, CTR 3.7%, 평균 순위 9.6으로 직전 기준선과 같았다. 일반 기술 블로그/테크 블로그 쿼리는 계속 표에 없었으므로 신규 검색 순위 개선은 아직 입증되지 않았다.
- Search Console sitemap 보고서는 `https://www.techgotgan.co.kr/sitemap.xml`을 2026-11-11에 성공적으로 읽었고 133개 페이지를 발견했다. URL Inspection 상세의 일부 기술 허브에 표시된 `magisa.vercel.app/sitemap.xml`/일시 오류는 과거 sitemap 참조였고 현재 도메인의 sitemap 성공 상태와 구분한다.
- 2026-11-11 Google 검색 스냅샷은 `pws=0`, `hl=ko`, `gl=kr`로 서울에서 확인했다. `기술 블로그 모음`, `기술 블로그`, `테크 블로그`, `React 기술 블로그`, `Kubernetes 기술 블로그` 모두 첫 페이지 9개 자연 검색 결과에 테크곳간이 없었고, 첫 페이지에 AI 개요가 표시됐다. `기술 블로그 모음`, `테크 블로그`, `React 기술 블로그`, `Kubernetes 기술 블로그`는 11~20위 결과도 확인했으며 테크곳간은 없었다. 모음형 상위 결과는 TechBlogPosts와 Velopers, 기술 태그형 상위 결과는 devBlog.kr과 Velopers였다. 이는 한 번의 서울 지역 SERP 스냅샷이며 Search Console 평균 순위와 같은 측정치가 아니다.
- 경쟁 SERP에 나타난 DEVOCEAN은 Techgotgan `/sources`에 중복이 없어 `데보션 (DEVOCEAN) 기술 블로그 & 커뮤니티`로 추가했다. 미리보기에서 기술 글 10개가 확인됐고 즉시 수집 결과 `새 글 10개를 가져왔어요.`가 표시됐다. Production `/blogs`는 활성 소스 85개를 표시하며 DEVOCEAN 회사별 허브가 sitemap에 포함됐다. 검색 성과나 색인 반영은 아직 확인하지 않았다.
- 2026-11-11 Google 검색을 개인화 비활성화(`pws=0`), 한국어/대한민국(`hl=ko`, `gl=kr`)로 확인했다. `기술 블로그 모음`, `기술 블로그`, `테크 블로그`, `React 기술 블로그`, `Kubernetes 기술 블로그` 모두 첫 페이지 9개 자연 검색 결과에서 테크곳간이 보이지 않았고, 네 검색어의 페이지 2(11~20위)에도 나타나지 않았다. 첫 페이지에는 AI 개요가 표시됐다. 상위 모음형 결과는 TechBlogPosts와 Velopers, React/Kubernetes 태그형 결과는 devBlog.kr와 Velopers였다. 이는 한 번의 서울 지역 검색 스냅샷이며 Search Console 순위와 동일한 지표로 취급하지 않는다.
- 경쟁 결과와 검색 의도를 대조해 Google `기술 블로그` 결과 1페이지에 나타난 DEVOCEAN을 Production 소스 목록에서 찾아보았다. 중복이 없고 자동 스크래핑 미리보기에서 기술 글 10개가 확인되어 2026-11-11에 `데보션 (DEVOCEAN) 기술 블로그 & 커뮤니티`를 등록하고 즉시 수집했다. 등록 성공 메시지는 `스크래핑 방식으로 등록됨`, 수집 성공은 `새 글 10개를 가져왔어요.`였으며, 이후 `/blogs`와 sitemap에서 새 허브를 확인했다. Production 등록 소스 수는 86개(85개 활성, 1개 일시중지)로 표시된다. 게시 이후 Google 노출·색인은 아직 확인되지 않았다.
- DEVOCEAN 수집 후 `/technologies/kubernetes`는 5개 결과만 보여주고, 수집된 `쿠버네티스로 여는 AI 추론 인프라` 글은 허브에 나타나지 않았다. 이 글은 `k8s` 태그와 관련 제목을 가진 상태다. 기존 태그 결과 20개를 가져온 다음 관련성 필터를 적용하고, 태그 글이 3개 이상이면 검색 보강을 건너뛰는 구조가 태그 후보 바깥의 관련 글을 누락시킬 수 있다. PR #232에서 태그 결과가 10개 미만인 허브는 활성 발행처의 전체 검색 결과를 제목·요약 기술 용어/별칭으로 다시 필터링해 최대 20개까지 보강했다.
- Pages 색인 보고서는 마지막 업데이트가 2026-11-06이었다. 당시 69개 색인, 1,888개 미색인이었으며, 미색인 사유는 noindex 1,764, 404 11, 대체 canonical 9, 크롤링됐지만 미색인 99, 발견됐지만 미색인 5였다. `noindex`는 의도된 기사 상세 페이지가 포함되므로 오류로 간주하지 않는다. 99개 예시의 기술 허브 4개(Spark, Cloud, LLM, Kafka)는 11월 11일 개별 URL 검사에서 이미 Google에 등록된 것으로 확인되어 이 보고서는 최신 URL 상태보다 늦었다. 5개 발견 예시는 `/digest/2026-W45`, `/topics`, `/topics/backend`, `/topics/devops`, `/topics/mobile`이었다.
- PR #229는 2026-11-11 04:40:38 UTC에 병합됐고 Vercel Production 배포가 성공했다. 공개 Production 홈은 HTTP 200과 자체 canonical을 반환하고 서버 렌더링 HTML에서 프론트엔드·백엔드·AI·머신러닝·DevOps·모바일 주제 허브로 가는 직접 링크를 확인했다. Production sitemap에도 이 링크 대상이 포함됐으며 홈 `lastmod`는 `2026-11-11T04:37:02Z`다. 배포 후 Google 재크롤링과 비브랜드 노출 변화는 아직 미확인이다.
- PR #232는 2026-11-11 05:51:26 UTC에 병합·Production 배포됐다. 배포 후 공개 HTML에서 React, Kubernetes, LLM, SQL 허브 각각 관련 글 20개를 확인했다. Search Console은 React(마지막 크롤링 11월 9일 01:39 KST), Kubernetes(11월 7일 23:28 KST)를 여전히 색인된 것으로 표시했으며, 두 URL 모두 이미 색인 요청 대기 상태라 중복 요청은 보내지 않았다. Search Console Performance 날짜 범위는 11월 8일에서 갱신되지 않아 순위 효과는 아직 측정할 수 없다. DEVOCEAN의 쿠버네티스 글은 허브 첫 20개에는 여전히 보이지 않아, 수집 날짜가 없는 스크랩 글의 정렬/후보 보강은 추가로 점검해야 한다.
- 11월 11일 Search Console의 `/technologies/spark`, `/technologies/cloud`, `/technologies/llm`, `/technologies/kafka` URL 검사는 모두 Google 색인, Googlebot 스마트폰 fetch 성공, 색인 허용, 자체 canonical을 표시했다. 이 페이지들은 11월 6일 색인 보고서에서 미색인으로 집계된 예시였으나 현재 개별 URL 검사 결과가 더 최신이므로 과거 페이지 보고서 수치와 구분한다. 기술 허브의 색인은 확인됐지만 이 쿼리의 노출·클릭 증가는 아직 확인되지 않았다.
- 11월 11일 Pages 보고서는 마지막 업데이트가 11월 6일이고 69개 색인, 1,888개 미색인을 표시했다. 그중 1,764개는 의도된 `noindex`, 11개는 404, 9개는 대체 canonical, 99개는 크롤링 후 미색인, 5개는 발견 후 미색인이었다. 발견 후 미색인 표본에는 `/topics`, `/topics/backend`, `/topics/devops`, `/topics/mobile`, `/digest/2026-W45`가 포함됐다. 현재 개별 URL 검사에서 `/topics/backend`와 `/topics/devops`는 아직 발견됨·미색인·크롤링 기록 없음, `/topics/mobile`은 Google 미인지로 나타났으므로 오래된 보고서 수치와 최신 검사를 함께 기록한다.
- sitemap 보고서는 2026-11-11에 `https://www.techgotgan.co.kr/sitemap.xml`을 성공적으로 읽고 133개 URL을 발견했다. 일부 URL Inspection 화면에는 과거 `magisa.vercel.app/sitemap.xml` 출처와 일시 오류가 표시됐지만, 현재 도메인 sitemap 보고서는 성공 상태다.
- 다음 Search Console 비교에서는 11월 6일 기술 용어 허브, 11월 11일 `/blogs` 스니펫, `/cases` 색인, 홈의 직접 주제 링크를 변경별로 구분한다. 성과 기준일은 Search Console 데이터 종료일을 확인한 뒤 정하고, 색인·크롤링·요청 접수를 순위나 유입 상승으로 계산하지 않는다.

- 원격 Supabase의 `source_suggestions` 테이블은 존재하며, 예상 컬럼과 RLS 활성화 상태를 확인했다.
- `0013_tokenized_article_search.sql`과 `0014_public_hub_queries.sql`을 2026-10-19에 대상
  `magisa-reader` 프로젝트의 SQL Editor에서 적용했다. 검색 RPC는 `react typescript` 조회에서 10건을
  반환했고, 공개 허브 RPC는 블로그 36개와 색인 가능한 주제 8개를 반환했다. 허브 RPC는 `service_role`에
  실행 권한이 있고 `anon`에는 없는 것도 확인했다. Dashboard migration history 테이블은 존재하지 않아
  CLI 마이그레이션 이력은 별도로 기록되지 않았다.
- Supabase Auth Site URL을 `https://techgotgan.vercel.app`으로 변경하고
  `https://techgotgan.vercel.app/auth/callback`을 redirect allowlist에 추가했다. 기존 호스트와 로컬 주소는
  유지했다. Google OAuth 동의 화면도 테크곳간과 새 홈페이지·개인정보처리방침 주소로 갱신했다.
- Search Console에서 `https://techgotgan.vercel.app/` 속성 소유권을 확인하고 `/sitemap.xml`을 제출했다.
  Google이 sitemap을 성공적으로 읽어 60개 URL을 발견했다. 검색 성과 기준선은 데이터 처리가 끝난 뒤 기록한다.
- PR #2가 2026-10-19에 프로덕션에 배포됐다. 홈·개인정보 처리방침·RSS·robots·sitemap이 HTTP 200을
  반환하고 canonical·Open Graph·sitemap은 새 호스트를 사용한다. sitemap에는 URL 60개와 lastmod 59개가
  있으며, 홈 lastmod가 원격 DB 최신 피드 발견 시각과 일치한다. 기존 `magisa.vercel.app`은 경로와 쿼리를
  보존하는 `308`으로 새 주소에 전달한다.
- Google OAuth로 프로덕션 로그인을 완료했다. 로그인한 계정의 기본 `안읽음` 탭은 비어 있었지만 `전체` 탭과
  `react typescript` 검색(10건)은 정상 응답했다.
- GA4 속성과 웹 스트림을 `Techgotgan` / `Techgotgan Web`으로 정리하고 스트림 주소를 새 호스트로 바꿨다.
  새 Search Console 속성을 이 GA4 속성에 연결했다. GA4 데이터 수정에서 `q` URL 매개변수를 가리도록 하고,
  Enhanced Measurement의 검색어 매개변수 목록에서도 `q`를 제거했다. Tag Assistant에서 `q`가 있는 URL을
  확인한 결과 `page_view.page_location`에는 `(redacted)`가 들어가고 `view_search_results.search_term` 이벤트는
  생성되지 않았다.
- Amplitude 키는 Vercel Production과 Preview에 존재한다. 프로덕션 확인 요청은 200으로 응답했고, 검색 이벤트
  payload에는 `query_length`와 결과 지표만 있고 검색어 원문은 없었다. Preview에서 분석이 실행되지 않도록
  `NEXT_PUBLIC_ANALYTICS_ENABLED=true`를 Production에만 추가했고 소스 코드에 이 플래그 게이트를 추가했다.
  PR #4가 병합·배포됐다. 2026-10-19 재확인에서 Preview는 GTM·GA4·Amplitude 요청 없이 열렸고,
  Production에서는 GTM·Google 태그가 실행돼 GA4 `page_view`가 전송됐다. `?q=prod-privacy-check-20261019`
  요청의 `page_location`에는 `q=(redacted)`가 들어갔으며 별도 `view_search_results` 요청은 없었다.
- GTM 최신 게시 버전 5에는 Google 태그와 `GA4-article_click` 등 2개 태그·2개 트리거가 포함돼 있다.
  작업공간에는 게시 대기 변경사항이 없어서 불필요한 새 버전을 만들지 않았다.
- Search Console `/sitemap.xml` 상태는 성공이며 발견 페이지 수는 60개다. 실적 보고서는 2026-10-19 확인 시
  “데이터를 처리하는 중”으로 표시되고 검색어 표가 비어 있었다. Google 처리가 끝나면 브랜드/비브랜드 기준선을
  기록한다.
- Amplitude Browser SDK의 Remote Config는 기본 활성화되어 있어 원격 Autocapture 설정이 코드의
  `autocapture: false`를 다시 켤 수 있다. 이를 막기 위해 SDK 초기화에서
  `remoteConfig.fetchRemoteConfig: false`를 지정하고, Amplitude의 IP 주소·브라우저 언어·플랫폼 메타데이터
  수집도 비활성화했다. 개인정보처리방침은 GA4의 대략적인 위치·브라우저·기기 정보와 client ID, Amplitude
  브라우저/세션 식별자, 이벤트 범위, 계정 탈퇴 후 보유 한계를 설명하도록 갱신했다.
- 주제·블로그 허브의 기사 카드도 홈 피드와 같은 `ArticleLink`를 사용한다. `article_click`은 카드 클릭 후 서비스 안의
  기사 미리보기를 연 이벤트이며, 외부 원문 사이트 방문과는 구분한다. 원문 CTA는 `source_article_click`로 기록한다.
- Amplitude의 `page_viewed`와 후속 이용 이벤트에는 안전한 UTM 값과 외부 유입 도메인을 세션 기준으로 붙여 채널별
  유입·검색·원문 이동·공유를 비교한다. 검색 이벤트는 검색어 원문 대신 길이·단어 수·결과 수·주제·소스 필터만 기록한다.
- 브라우저 아이콘은 `곳간 지붕과 글 선반` 심볼로 교체했고, 헤더 워드마크에도 같은 심볼을 붙였다.
- `0013`·`0014`는 Dashboard SQL Editor에서 적용돼 CLI migration history에 기록되지 않았다. 원격 스키마와 기존
  migration 상태를 대조해 이력을 정리하기 전에는 `supabase db push`를 실행하지 않는다.

## 보류: 멀티테넌시(사용자별 소스 목록)

로그인한 사용자가 각자 자기 블로그 목록을 관리하게 하려면 `sources.user_id`(이미 nullable 컬럼으로
존재, 2026-07-28 결정 참고)를 실제로 채우고, 글 목록/수집 파이프라인을 사용자별로 분리해야 한다. 이건
"성장 전략 실행" 범위를 넘어서는 제품 방향 결정이라 이번엔 진행하지 않았다 — 필요하면 별도로 논의.

## 마케팅과 기술 측정 기준

현재 전략의 목표는 공개 사용 확대라는 가설에 기반하며, 유입·활성화·재방문에 대한 실제 기준값은 아직 확인되지 않았다. 검색 유입을 개선했다고 판단하기 전에 다음 지표의 기준선을 Search Console과 제품 분석에서 확보한다.

| 단계 | 지표 | 측정 방법 |
|---|---|---|
| 유입 | 비브랜드/브랜드 검색 노출·클릭·CTR | Search Console에서 쿼리 유형을 나눠 비교 |
| 첫 가치 경험 | 랜딩 사용자 중 원문 사이트를 연 비율 | Amplitude `source_article_click`의 고유 사용자와 UTM/referrer·화면 유형 비교 |
| 실제 로그인 | 캠페인별 인증 세션 고유 사용자와 가입/로그인 단계별 이탈 | `auth_page_viewed` → `auth_attempt_started` → `authenticated_session_started`를 UTM/referrer·인증 방식별로 비교 |
| 탐색 품질 | 검색 실행 수, 결과 0건 비율, 결과 후 원문 클릭률 | `article_search_completed`에 글자 수·단어 수·결과 수만 기록하고 검색어 원문은 저장하지 않음 |
| 재방문 | 7일 내 다시 방문해 읽음·즐겨찾기·원문 클릭을 한 사용자 | Amplitude의 재방문 사용자 및 이벤트 흐름 |

Amplitude는 전체 URL·검색어를 자동 수집하지 않는다. `page_viewed`는 경로와 제한된 UTM 값/외부 유입 도메인만, `article_search_completed`는 검색 길이·단어 수·결과 수만 전송한다. `source_article_click`은 클릭 화면 유형과 원문 발행 도메인만 기록하며 기사 URL·제목·식별자는 보내지 않는다. `authenticated_session_started`는 헤더에서 Supabase 인증 사용자를 확인했을 때만 발생하고 인증 방식만 보낸다. UTM과 외부 유입 도메인은 브라우저 세션 저장소에서 30분 비활동 후 만료한다. `article_click`은 서비스 안의 기사 미리보기를 연 이벤트이며, 원문 이동 비교에는 `source_article_click`을 쓴다. GA4는 URL의 `q` 값을 Data Redaction에서 가리고 Enhanced Measurement 검색어 매개변수에서도 `q`를 제외했다. Production GA4 `page_view`에서 `q=(redacted)`를 확인했다. Search Console 속성은 GA4에 연결했다. 검색 유입과 전환은 최신 GA4/Search Console 원자료를 확인한 뒤 비교하고, 색인·제출 상태를 실제 유입으로 간주하지 않는다.

## 브랜드 결정 사항

### 결정: 테크곳간 (Techgotgan)

최초 전략 검토 당시 기존 `Magisa` URL과 `매일 읽는 테크 기사` 설명문은 고유 브랜드를 만들지 못했고, 라이브 홈의 첫 제목도 `글 목록`에 그쳐 서비스 용도가 흐렸다. 공개 이름을 `테크곳간`으로 정하고 "테크 블로그 글을 한곳에서 찾아 읽는다"는 설명을 붙였다. 이후 Vercel 주소를 `techgotgan.vercel.app`으로 바꾸고 소스와 프로덕션 SEO 값을 정렬했다.

검색 결과에서 기술 블로그를 모아 보여주는 제품은 이미 존재한다. 예를 들어 [Tech Tab](https://chromewebstore.google.com/detail/tech-tab-%EC%83%88-%ED%83%AD%EC%97%90%EC%84%9C-%EB%A7%8C%EB%82%98%EB%8A%94-%EA%B5%AD%EB%82%B4-%EB%B9%85%ED%85%8C%ED%81%AC/kobpfgadkgconpdpdppekbioiebnoggc?hl=en)은 새 탭에서 기술 블로그 피드를 보여주고, [한눈IT](https://dev.to/hanun_9b2547365f8fff54006/i-built-a-platform-that-aggregates-30-it-news-sources-so-you-dont-have-to-check-them-all-4mok)은 여러 IT 소스의 글을 모은다고 설명한다. 그러므로 이름만 바꾸는 것으로 차별화를 주장하지 않는다. 테크곳간이 실제로 제공하는 전체 글 검색, 주제·발행처 허브, 읽음·즐겨찾기, 주간 아카이브와 RSS를 첫 화면에서 선명하게 설명한다.

2026-10-19 최초 확인 기준 `techgotgan.com`, `.kr`, `.co.kr`은 각 등록기관 RDAP에서 등록 레코드를 찾지 못했다. Vercel 프로젝트 주소를 바꾼 직후에는 새 호스트의 `robots.txt`, sitemap, HTML canonical·Open Graph URL이 `magisa.vercel.app`을 가리켰고 이전 호스트는 `DEPLOYMENT_NOT_FOUND`였다. 이후 소스와 외부 설정을 갱신해 새 호스트를 배포하고 구 호스트를 308 리다이렉트로 연결했다.

RDAP와 공개 HTTP 응답은 조회 시점의 상태일 뿐 구매 가능 여부, 상표권, 유사 상호까지 보장하지 않는다. canonical·Open Graph·robots·sitemap·RSS는 현재 새 호스트를 사용한다. OAuth와 Supabase Auth, Search Console, GA4 스트림도 `techgotgan.vercel.app`에서 정렬을 시작했다. `magisa.vercel.app`은 새 호스트로 308 리다이렉트한다. `techgotgan.vercel.app`은 원래 별도 200 응답이었으나, PR #101 이후 무쿠키 요청은 `www.techgotgan.co.kr`로 308되고 쿠키가 있는 요청은 세션 보존을 위해 기존 호스트에 유지된다. 맞춤 도메인 구매나 상표권 확인은 별도 도메인 도입 결정 전까지 보류한다.

## 2026-10-19 최초 라이브 점검 (배포 전)

- 공개 홈과 주제·블로그 페이지는 200 응답을 반환했고, 홈 설명은 수집 피드와 읽음·즐겨찾기를 안내했다. 하지만 Search Console 페이지는 로그인 화면으로 이동해 검색 노출·클릭 기준선을 확인할 수 없었다.
- 공개 sitemap의 모든 항목은 `2026-09-22`를 `lastmod`로 표시했지만, 홈에는 2026-10-18 날짜의 새 글이 보였다. 콘텐츠 발견 시각을 사용하도록 바꾼 코드를 배포한 뒤 sitemap의 `lastmod`가 실제 데이터와 맞는지 재확인한다.
- `/topics`는 당시 글이 없는 카테고리도 모두 연결했고, 주제 허브는 최신 피드 200건만 사용했다. `0014` 이후에는 활성 소스의 전체 아카이브에서 주제별 최근 글 20건을 읽고, 빈 주제는 목록·sitemap에서 빼며 페이지에 `noindex`를 적용한다.
- 검색어는 주소의 `q`에 남겨 링크로 공유할 수 있다. 당시 GTM/GA 설정은 계정 접근이 없어 확인하지 못했다. 이후 계정에서 GA4의 `q` 수집을 차단하고 Search Console 속성을 연결했다(위 현재 적용·배포 상태 참고).

## 2026-12-22 정확 쿼리 순위 목표

Google Search Console `sc-domain:techgotgan.co.kr`의 최신 완결 28일 데이터(11/23~12/20)는 정확 검색어 `테크 블로그` 2노출·0클릭·평균 순위 38.0, `기술 블로그` 5노출·0클릭·평균 순위 35.4였다. `/blogs` 메타데이터와 공통 헤더를 바꾼 PR #305를 Worker 소스에 병합하고 버전 `530b634d`를 Production에 배포했다. Googlebot 스마트폰은 배포 뒤 12/22 23:23 KST에 `/blogs`를 다시 크롤링했고 crawled HTML에서 새 title·description·H1을 확인했다. Performance 데이터는 아직 12/20에 끝나 순위 효과는 미확인이다. PR #308에서 README의 `/blogs` 링크 문구와 오래된 주간 큐레이션 링크를 갱신했다. 다음 점검과 성공 조건은 [2026-12-22 검색 순위 목표](search-ranking-tech-blog-2026-12-22.md)에 기록한다.
