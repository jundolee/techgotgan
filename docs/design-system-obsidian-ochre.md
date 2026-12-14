# 테크곳간 디자인 템플릿 — Obsidian & Ochre (Refined Neubrutalism)

테크곳간과 향후 신규 페이지·실험 화면에 공통으로 재사용하는 **Obsidian & Ochre 정제된 뉴브루탈리즘(Refined Neubrutalism)** 디자인 템플릿 가이드입니다.

## 1. 디자인 원칙

1. **95% 모노크롬 + 5% 골든 오커(Ochre)**: 글 제목과 요약 읽기에 시선을 집중시키기 위해 전체 면적의 95%를 차분한 스톤 화이트(`#F7F7F5`)·화이트(`#FFFFFF`)·옵시디언(`#111214`)으로 구성하고, 브랜드 포인트 컬러(`#D98218`)는 의도된 핵심 지점에만 제한적으로 사용합니다.
2. **정제된 하단 렛지(Bottom Ledge) 뉴브루탈리즘**: 두꺼운 검정 테두리와 사선 그림자 대신, **얇은 1px 외곽선 + 옅은 수직 하단 렛지 섀도우(`0 3px 0`) + 둥근 모서리(`14px~16px`)**로 구조감과 가독성을 동시에 확보합니다.
3. **보더의 선택적 사용**: 구조적 단위(아티클 카드, 상태 탭 바, 검색 버튼, 모달, 상세 읽기 카드)에만 외곽선과 하단 렛지를 적용합니다. 탐색 메뉴·카테고리/블로그/개수 드롭다운·카드 내부 배지·푸터에는 불필요한 테두리를 두지 않습니다.
4. **PC 최대 폭 활용**: 데스크탑에서 불필요한 좁은 중앙 제한(`720px`)을 두지 않고 뷰포트 전체 폭을 활용하되, 아티클 상세처럼 긴 본문을 정독하는 페이지에만 읽기 적정 폭(`920px`)을 부여합니다.

---

## 2. CSS 토큰 (`src/app/globals.css`)

```css
:root {
  /* Canvas & Surface */
  --background: #f7f7f5;
  --foreground: #111214;
  --nb-paper: #f7f7f5;
  --nb-surface: #ffffff;
  --nb-surface-muted: #efefec;

  /* Ink */
  --nb-ink: #111214;
  --nb-muted: #616266;

  /* Brand Accent — Golden Ochre (곳간·수확 모티프) */
  --nb-accent: #d98218;
  --nb-accent-hover: #bc6e10;
  --nb-accent-soft: #fdf4e6;
  --nb-accent-fg: #ffffff;

  /* Borders (얇은 1px 라인) */
  --nb-border: 1px solid rgba(17, 18, 20, 0.2);
  --nb-border-strong: 1px solid rgba(17, 18, 20, 0.38);
  --nb-border-subtle: 1px solid rgba(17, 18, 20, 0.1);

  /* Soft Bottom Ledge Shadows (수직 하단 렛지) */
  --nb-ledge-sm: 0 2px 0 rgba(17, 18, 20, 0.12);
  --nb-ledge-md: 0 3px 0 rgba(17, 18, 20, 0.14);
  --nb-ledge-lg: 0 4px 0 rgba(17, 18, 20, 0.2);

  /* Radius */
  --nb-radius-sm: 10px;
  --nb-radius-md: 16px;
  --nb-radius-lg: 20px;
}
```

---

## 3. 컬러 역할 및 사용 규칙

| 토큰 | 값 | 사용처 | 피해야 할 사용처 |
| :--- | :--- | :--- | :--- |
| `--nb-paper` | `#F7F7F5` | 전체 페이지 배경 (`body`) | 카드 내부 배경 |
| `--nb-surface` | `#FFFFFF` | 카드, 상태 탭 바, 검색창, 모달, 상세 본문 시트 | — |
| `--nb-surface-muted` | `#EFEFEC` | 드롭다운 트리거, 보기 전환 트랙, 카드 메타 배지, 읽은 글 카드 | 강조 CTA |
| `--nb-ink` | `#111214` | 제목, 선택된 상태 탭, 주요 CTA 기본 배경 | 장식용 두꺼운 테두리 |
| `--nb-muted` | `#616266` | 본문 요약, 발행일, 비활성 탭/헤더 메뉴 | 제목 텍스트 |
| `--nb-accent` | `#D98218` | 히어로 아이브로우 도트, 온보딩 `→` 원형 아이콘, 선택된 주제 필터, 카드 호버 제목 밑줄, 저장된 별표, 회원가입 버튼 호버 | 카드 전체 배경, 다수의 배지 동시 도배 |
| `--nb-accent-soft` | `#FDF4E6` | 저장됨(즐겨찾기) 버튼 배경 등 미세 틴트 | 대형 배너 배경 |

---

## 4. 레이아웃 & 반응형 규칙

- **공통 컨테이너 (`.app-shell`)**: `width: 100%; max-width: none; padding: 20px clamp(20px, 3.5vw, 56px) 80px;` (모바일 `<=640px`: `padding: 14px 14px ...`)
- **카드 그리드 (`.article-card-grid`)**: `grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 20px;` (`<=680px`에서 `gap: 14px`로 축소해 `641px`까지 1열 바운스 없이 2열 유지)
  - 1440px PC: 4열 / 1920px PC: 5열 / 1024px: 3열 / `421px–640px`: 2열 세로 스택 카드 / `<=420px`: 1열 컴팩트 가로 카드(`88px` 우측 썸네일)
- **리스트 보기 (`.article-card-grid.is-list-view`)**: `>1180px` 2열 가로 카드(`gap: 16px`), `<=1180px` 1열(`gap: 14px`, `<=640px` `gap: 12px` 및 `88px` 우측 썸네일)
- **아티클 상세 페이지 (`/articles/[id]`)**: `max-width: 920px` 중앙 화이트 시트 + `--nb-border` + `--nb-ledge-md`

---

## 5. 주요 컴포넌트 패턴

1. **오픈 헤더 (`src/components/page-header.tsx`)**:
   - 테두리 박스 없이 캔버스 위에 직접 배치하고 하단 `1px` 헤어라인만 유지합니다.
   - 데스크탑(`>900px`)에서는 `기업 블로그 · 주간 큐레이션 · 기술별 글 · 문제 해결 사례 · 더보기 ⌄`를 가로 메뉴로 통합하고, `<=900px`에서는 `둘러보기 ⌄` 드롭다운으로 자동 전환합니다.
2. **피드 2단 컨트롤 (`src/components/article-list.tsx`, `src/components/article-list-static-preview.tsx`)**:
   - **1행**: 상태 탭 바(`모든 글 / 읽지 않은 글 / 읽은 글 / 저장한 글`, 화이트 배경 + `--nb-border` + `--nb-ledge-sm`, 선택 탭 `#111214` 솔리드 필) + 우측 검색 버튼(데스크탑 동일 `46px` 높이·`14px` 라운드, 모바일 `<=640px` 동일 `44px` 높이·`12px` 라운드 및 `font-size: 13px; padding: 4px 4px` 1줄 배치).
   - **2행**: 보더 없는 틴트 툴바(`[보기 전환] · [전체 블로그 ⌄] · [전체 주제 ⌄] · [30개 ⌄]` + 우측 `모두 읽음`). `>600px`에서는 단일 행(`flex-wrap: nowrap`)을 유지하고, `<=600px`에서는 2단 CSS Grid로 전환해 1행에 `[보기 전환]`(좌)·`모두 읽음`(우), 2행에 확장된 `[전체 블로그 ⌄]`·`[전체 주제 ⌄]`·`[30개 ⌄]`를 고르게 배치합니다.
3. **아티클 카드 (`src/components/article-row.tsx`)**:
   - 카드 뷰와 리스트 뷰 모두 `--nb-surface` + `--nb-border` + `--nb-ledge-md` 기본 스타일과 호버(`translateY(-2px)` + `rgba(17, 18, 20, 0.38)` 보더 + `--nb-ledge-lg` + 제목 오커 밑줄) 및 읽음 상태(`.is-read`: `--nb-surface-muted` + `rgba(17, 18, 20, 0.12)` 보더 + `0 1px 0 rgba(17, 18, 20, 0.08)`)를 동일하게 공유합니다.
   - 카드 상단 메타(`.article-row-meta`)는 카드/리스트 뷰 모두 단일 행 플렉스(`min-height: 36px`)로 통일하며, 출처 배지는 말줄임(`min-width: 0; overflow: hidden;`)으로 축소되고 카테고리·액션 영역은 고정 폭을 유지합니다.
   - 썸네일(`.article-row-thumb-aspect img`)은 `object-fit: contain !important`와 `var(--nb-surface-muted)` 배경 + `1px solid rgba(17, 18, 20, 0.08)` 프레임을 적용해 기술 블로그 OG 배너·로고 텍스트 잘림을 방지합니다.
   - 출처/카테고리 배지(`.article-row-meta .seed-badge__root`)는 보더와 인셋 섀도우를 제거한 차분한 모노크롬 필로 통일합니다.
