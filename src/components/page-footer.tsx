import Link from "next/link";
import { SITE_NAME } from "@/app/seo";

export function PageFooter() {
  return (
    <footer className="app-footer">
      <div className="app-footer-links">
        <Link href="/terms" className="app-footer-link">
          이용약관
        </Link>
        <span className="app-footer-separator" aria-hidden="true">·</span>
        <Link href="/privacy" className="app-footer-link app-footer-link-privacy">
          개인정보처리방침
        </Link>
        <span className="app-footer-separator" aria-hidden="true">·</span>
        <Link href="/suggest#feature-feedback" className="app-footer-link">
          기능 피드백
        </Link>
        <span className="app-footer-separator" aria-hidden="true">·</span>
        <a
          href="https://docs.google.com/forms/d/e/1FAIpQLSf9w02napgTzURICNKqpyftOUFT0xucFZ31JS1m9MmxyLyR5g/viewform"
          target="_blank"
          rel="noopener noreferrer"
          className="app-footer-link"
        >
          게시글 삭제 요청
        </a>
        <span className="app-footer-separator" aria-hidden="true">·</span>
        <a href="/feed.xml" className="app-footer-link">
          RSS
        </a>
      </div>
      <p className="app-footer-copy">
        © {new Date().getFullYear()} {SITE_NAME}. All rights reserved.
      </p>
    </footer>
  );
}
