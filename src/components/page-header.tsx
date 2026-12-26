import Link from "next/link";
import { Icon, Text } from "@seed-design/react";
import { IconChevronDownSmallLine } from "@karrotmarket/react-monochrome-icon";
import { AudienceLandingActionLink } from "@/components/audience-landing-action-link";
import { BrandLink } from "@/components/brand-link";

export function PageHeader({
  navHref,
  navLabel,
  authSlot,
  exploreMenu = false,
}: {
  navHref?: string;
  navLabel?: string;
  authSlot?: React.ReactNode;
  exploreMenu?: boolean;
}) {
  const shortLabel = navLabel ? navLabel.replace(/하기$/, "") : "";

  return (
    <header className="page-header-container">
      <div className="page-header-left">
        <BrandLink />
        {exploreMenu && (
          <nav className="page-header-desktop-nav" aria-label="주요 메뉴">
            <Link href="/blogs">회사별 기술 블로그</Link>
            <Link href="/digest">주간 큐레이션</Link>
            <Link href="/technologies">기술별 글</Link>
            <Link href="/cases">문제 해결 사례</Link>
            <details className="page-header-explore">
              <summary>
                <span>더보기</span>
                <span className="page-header-explore-chevron" aria-hidden="true">
                  <Icon svg={<IconChevronDownSmallLine />} />
                </span>
              </summary>
              <nav aria-label="추가 탐색">
                <Link href="/guides">실무 가이드</Link>
                <Link href="/topics">주제별 글</Link>
                <AudienceLandingActionLink href="/for-product-teams" action="explore_menu_entry">
                  직무별 활용법
                </AudienceLandingActionLink>
              </nav>
            </details>
          </nav>
        )}
      </div>

      <div className="page-header-actions">
        {exploreMenu && (
          <details className="page-header-explore page-header-mobile-explore">
            <summary>
              <span>둘러보기</span>
              <span className="page-header-explore-chevron" aria-hidden="true">
                <Icon svg={<IconChevronDownSmallLine />} />
              </span>
            </summary>
            <nav aria-label="콘텐츠 탐색">
              <Link href="/blogs">회사별 기술 블로그</Link>
              <Link href="/digest">주간 큐레이션</Link>
              <Link href="/technologies">기술별 글</Link>
              <Link href="/cases">문제 해결 사례</Link>
              <Link href="/guides">실무 가이드</Link>
              <Link href="/topics">주제별 글</Link>
              <AudienceLandingActionLink href="/for-product-teams" action="explore_menu_entry">
                직무별 활용법
              </AudienceLandingActionLink>
            </nav>
          </details>
        )}
        {navHref && navLabel && (
          <Link href={navHref} className="page-header-nav-link">
            <Text as="span" textStyle="t3Regular" color="var(--seed-color-fg-neutral-muted)">
              <span className="page-header-nav-label-full">{navLabel} →</span>
              <span className="page-header-nav-label-short">{shortLabel} →</span>
            </Text>
          </Link>
        )}
        {authSlot}
      </div>
    </header>
  );
}
