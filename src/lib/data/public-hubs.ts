import "server-only";
import { cache } from "react";
import { CATEGORIES, type ArticleCategory } from "@/lib/categories";
import { getCachedArticlesForSource, type ArticleListItem } from "@/lib/data/articles";
import { listSources, type Source } from "@/lib/data/sources";
import {
  fetchCachedFromSupabase,
  fetchCachedRpcFromSupabase,
  fetchUncachedFromSupabase,
} from "@/lib/supabase/cached-rest";
import { SITE_URL } from "@/app/seo";

const MAX_HUB_ARTICLES = 20;

export { SITE_URL };

export const PUBLIC_CATEGORY_IDS = CATEGORIES.filter((category) => category.id !== "all").map(
  (category) => category.id
) as ArticleCategory[];

export interface PublicCategoryMeta {
  label: string;
  title: string;
  description: string;
}

export interface PublicTechnologyTermMeta {
  slug: string;
  label: string;
  tag: string;
  query: string;
  category: ArticleCategory;
  title: string;
  description: string;
}

export interface PublicTechnologyHub {
  term: PublicTechnologyTermMeta;
  articles: PublicHubArticle[];
  sourceCount: number;
  relatedTags: PublicTechnologyTagSummary[];
  lastModified: string | null;
}

export interface PublicTechnologyTagSummary {
  label: string;
  articleCount: number;
}

export interface PublicTechnologyIndexItem {
  term: PublicTechnologyTermMeta;
  articleCount: number;
  lastModified: string | null;
}

export const MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES = 8;
const MAX_PUBLIC_TECHNOLOGY_ARTICLES = 20;
const MAX_PUBLIC_TECHNOLOGY_CANDIDATES = 100;
const PUBLIC_TECHNOLOGY_INDEX_CANDIDATE_LIMIT = 1000;
const PUBLIC_TECHNOLOGY_INDEX_QUERY_BATCH_SIZE = 8;
const MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK = 10;

export const PUBLIC_TECHNOLOGY_TERMS: PublicTechnologyTermMeta[] = [
  {
    slug: "react",
    label: "React",
    tag: "react",
    query: "react",
    category: "frontend",
    title: "React(리액트) 기술 블로그 최신 글",
    description: "React(리액트) 컴포넌트, 렌더링, 상태 관리와 제품 적용 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "vue",
    label: "Vue.js",
    tag: "vue",
    query: "vue",
    category: "frontend",
    title: "Vue.js 기술 블로그 최신 글",
    description: "Vue.js와 Nuxt를 활용한 프론트엔드 구성, 렌더링과 제품 개발 사례를 기업 기술 블로그에서 모았습니다.",
  },
  {
    slug: "angular",
    label: "Angular",
    tag: "angular",
    query: "angular",
    category: "frontend",
    title: "Angular 기술 블로그 최신 글",
    description: "Angular 애플리케이션, 컴포넌트 설계와 웹 서비스 운영 사례를 기업 기술 블로그에서 모았습니다.",
  },
  {
    slug: "nextjs",
    label: "Next.js",
    tag: "nextjs",
    query: "nextjs",
    category: "frontend",
    title: "Next.js 기술 블로그 최신 글",
    description: "Next.js(넥스트.js) 렌더링, 라우팅, 캐시와 웹 서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "typescript",
    label: "TypeScript",
    tag: "typescript",
    query: "typescript",
    category: "frontend",
    title: "TypeScript 기술 블로그 최신 글",
    description: "TypeScript(타입스크립트) 타입 설계와 JavaScript 제품 개발 경험을 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "javascript",
    label: "JavaScript",
    tag: "javascript",
    query: "javascript",
    category: "frontend",
    title: "JavaScript(자바스크립트) 기술 블로그 최신 글",
    description: "JavaScript와 ECMAScript, 브라우저 기능과 웹 서비스 개발 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "css",
    label: "CSS",
    tag: "css",
    query: "css",
    category: "frontend",
    title: "CSS 기술 블로그 최신 글",
    description: "CSS, 디자인 시스템과 웹 화면 구현·성능 개선 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "spring",
    label: "Spring",
    tag: "spring",
    query: "spring",
    category: "backend",
    title: "Spring(스프링) 기술 블로그 최신 글",
    description: "Spring(스프링)과 Java 서버 개발, API 설계와 서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "kubernetes",
    label: "Kubernetes",
    tag: "k8s",
    query: "kubernetes",
    category: "devops",
    title: "Kubernetes(쿠버네티스) 기술 블로그 최신 글",
    description: "Kubernetes(쿠버네티스, K8s) 기반 배포, 컨테이너 운영과 인프라 개선 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "docker",
    label: "Docker",
    tag: "docker",
    query: "docker",
    category: "devops",
    title: "Docker 기술 블로그 최신 글",
    description: "Docker 컨테이너를 이용한 개발 환경, 빌드와 서비스 배포 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "llm",
    label: "LLM",
    tag: "llm",
    query: "llm",
    category: "ai_ml",
    title: "LLM 기술 블로그 최신 글",
    description: "대규모 언어 모델(LLM)의 제품 적용, 추론, 평가와 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "rag",
    label: "RAG",
    tag: "rag",
    query: "rag",
    category: "ai_ml",
    title: "RAG 기술 블로그 최신 글",
    description: "검색 증강 생성(RAG), 임베딩과 지식 검색 구현 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "agent",
    label: "AI 에이전트",
    tag: "agent",
    query: "agent",
    category: "ai_ml",
    title: "AI 에이전트 기술 블로그 최신 글",
    description: "도구를 사용하고 작업을 수행하는 AI 에이전트(Agent)의 구현·평가·운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "cloud",
    label: "클라우드",
    tag: "cloud",
    query: "cloud",
    category: "devops",
    title: "클라우드 기술 블로그 최신 글",
    description: "AWS·GCP 등 클라우드 인프라와 비용·안정성 개선 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "aws",
    label: "AWS",
    tag: "aws",
    query: "aws",
    category: "devops",
    title: "AWS 기술 블로그 최신 글",
    description: "Amazon Web Services(AWS)의 클라우드 인프라, 데이터, 보안과 서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "terraform",
    label: "Terraform",
    tag: "terraform",
    query: "terraform",
    category: "devops",
    title: "Terraform 기술 블로그 최신 글",
    description: "Terraform과 Terragrunt를 이용한 인프라 코드, 클라우드 환경과 배포 자동화 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "cicd",
    label: "CI/CD",
    tag: "cicd",
    query: "cicd",
    category: "devops",
    title: "CI/CD 기술 블로그 최신 글",
    description: "지속적 통합·배포(Continuous Integration/Continuous Delivery) 파이프라인과 개발 자동화 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "spark",
    label: "Apache Spark",
    tag: "spark",
    query: "spark",
    category: "data",
    title: "Apache Spark(스파크) 기술 블로그 최신 글",
    description: "Apache Spark(스파크)를 활용한 대규모 데이터 처리와 분석 파이프라인 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "python",
    label: "Python",
    tag: "python",
    query: "python",
    category: "backend",
    title: "Python(파이썬) 기술 블로그 최신 글",
    description: "Python(파이썬) 서버 개발, 데이터 처리와 AI 제품 적용 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "kotlin",
    label: "Kotlin",
    tag: "kotlin",
    query: "kotlin",
    category: "mobile",
    title: "Kotlin(코틀린) 기술 블로그 최신 글",
    description: "Kotlin(코틀린)을 이용한 Android 앱, 서버와 모바일 제품 개발 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "swift",
    label: "Swift",
    tag: "swift",
    query: "swift",
    category: "mobile",
    title: "Swift(스위프트) 기술 블로그 최신 글",
    description: "Swift와 SwiftUI를 활용한 iOS 앱, 동시성 처리와 모바일 제품 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "java",
    label: "Java",
    tag: "java",
    query: "java",
    category: "backend",
    title: "Java(자바) 기술 블로그 최신 글",
    description: "Java(자바) 애플리케이션, 서버 아키텍처와 서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "nodejs",
    label: "Node.js",
    tag: "nodejs",
    query: "nodejs",
    category: "backend",
    title: "Node.js 기술 블로그 최신 글",
    description: "Node.js(노드.js) 서버, 비동기 처리와 웹 서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "rust",
    label: "Rust",
    tag: "rust",
    query: "rust",
    category: "backend",
    title: "Rust(러스트) 기술 블로그 최신 글",
    description: "Rust(러스트)의 메모리 안전성, 동시성, 시스템 도구와 서비스 적용 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "sql",
    label: "SQL",
    tag: "sql",
    query: "sql",
    category: "data",
    title: "SQL 기술 블로그 최신 글",
    description: "SQL 쿼리, 데이터 모델링과 분석·서비스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "database",
    label: "데이터베이스",
    tag: "db",
    query: "database",
    category: "backend",
    title: "데이터베이스(DB) 기술 블로그 최신 글",
    description: "관계형·비관계형 데이터베이스(DB)의 스키마, 쿼리와 안정적인 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "postgresql",
    label: "PostgreSQL",
    tag: "postgres",
    query: "postgresql",
    category: "backend",
    title: "PostgreSQL 기술 블로그 최신 글",
    description: "PostgreSQL 데이터 모델링, 쿼리 성능과 안정적인 데이터베이스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "mysql",
    label: "MySQL",
    tag: "mysql",
    query: "mysql",
    category: "backend",
    title: "MySQL 기술 블로그 최신 글",
    description: "MySQL과 Aurora MySQL의 인덱스, 쿼리 성능과 데이터베이스 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "redis",
    label: "Redis",
    tag: "redis",
    query: "redis",
    category: "backend",
    title: "Redis 기술 블로그 최신 글",
    description: "Redis와 호환 저장소를 이용한 캐시, 데이터 처리와 서비스 성능 개선 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "mlops",
    label: "MLOps",
    tag: "mlops",
    query: "mlops",
    category: "ai_ml",
    title: "MLOps 기술 블로그 최신 글",
    description: "MLOps 파이프라인과 모델 학습·배포·관측을 자동화한 AI 개발 및 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "go",
    label: "Go",
    tag: "go",
    query: "go",
    category: "backend",
    title: "Go(Golang) 기술 블로그 최신 글",
    description: "Go(Golang) 언어로 구현한 서버, 분산 시스템과 개발 도구 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "cross-platform",
    label: "크로스 플랫폼 앱",
    tag: "cross-platform",
    query: "cross-platform",
    category: "mobile",
    title: "크로스 플랫폼 앱 기술 블로그 최신 글",
    description: "Flutter와 React Native 등 여러 모바일 플랫폼을 함께 지원하는 앱 개발 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "flutter",
    label: "Flutter",
    tag: "flutter",
    query: "flutter",
    category: "mobile",
    title: "Flutter 기술 블로그 최신 글",
    description: "Flutter와 Dart를 활용한 크로스 플랫폼 앱 개발, 상태 관리와 배포 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "ios",
    label: "iOS",
    tag: "ios",
    query: "ios",
    category: "mobile",
    title: "iOS 기술 블로그 최신 글",
    description: "Swift와 iOS 앱 개발, 모바일 제품 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "android",
    label: "Android",
    tag: "android",
    query: "android",
    category: "mobile",
    title: "Android(안드로이드) 기술 블로그 최신 글",
    description: "Android(안드로이드) 앱, Kotlin과 모바일 제품 개발·운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
  {
    slug: "kafka",
    label: "Kafka",
    tag: "kafka",
    query: "kafka",
    category: "data",
    title: "Kafka 기술 블로그 최신 글",
    description: "Apache Kafka(카프카) 기반 이벤트 스트리밍, 데이터 파이프라인과 운영 사례를 다룬 회사 기술 블로그 글입니다.",
  },
];

const PUBLIC_TECHNOLOGY_MATCH_TERMS: Record<string, string[]> = {
  react: ["react", "리액트"],
  vue: ["vue", "vue.js", "vuejs", "뷰", "뷰.js"],
  angular: ["angular", "앵귤러"],
  nextjs: ["next.js", "nextjs", "넥스트.js"],
  typescript: ["typescript", "타입스크립트"],
  javascript: ["javascript", "자바스크립트", "ecmascript"],
  css: ["css", "tailwind"],
  spring: ["spring", "스프링"],
  kubernetes: ["kubernetes", "k8s", "쿠버네티스"],
  docker: ["docker", "도커"],
  aws: ["aws", "amazon web services", "아마존 웹 서비스"],
  terraform: ["terraform", "테라폼", "terragrunt"],
  llm: ["llm", "gpt", "claude", "대규모 언어 모델", "large language model"],
  rag: ["rag", "검색 증강 생성", "retrieval augmented generation", "임베딩", "벡터 검색"],
  agent: ["agent", "에이전트"],
  cloud: ["cloud", "aws", "gcp", "클라우드"],
  cicd: ["ci/cd", "cicd", "continuous integration", "continuous delivery", "지속적 통합", "지속적 배포"],
  spark: ["spark", "스파크"],
  python: ["python", "파이썬"],
  java: ["java", "자바"],
  nodejs: ["node.js", "nodejs", "노드.js", "노드js"],
  kotlin: ["kotlin", "코틀린"],
  swift: ["swift", "swiftui", "스위프트"],
  rust: ["rust", "러스트"],
  sql: ["sql", "쿼리", "query"],
  database: ["database", "데이터베이스", "db", "mysql", "postgresql", "postgres", "redis", "mongodb", "rdbms"],
  postgresql: ["postgresql", "postgres", "포스트그레스"],
  mysql: ["mysql", "aurora mysql"],
  redis: ["redis", "레디스", "valkey"],
  mlops: ["mlops", "machine learning operations", "머신러닝 운영"],
  go: ["go", "golang", "고랭"],
  "cross-platform": ["cross-platform", "cross platform", "크로스 플랫폼", "flutter", "react native"],
  flutter: ["flutter", "플러터", "dart"],
  ios: ["ios", "swift", "swiftui"],
  android: ["android", "안드로이드", "kotlin"],
  kafka: ["kafka", "카프카"],
};

export const TITLE_REQUIRED_TECHNOLOGY_TERMS = new Set(["agent", "flutter", "go", "spark", "sql", "swift"]);

export function matchesTechnologyTermText(title: string, excerpt: string | null, termSlug: string): boolean {
  const normalizedTitle = title.normalize("NFKC").toLowerCase();
  const text = `${title} ${excerpt ?? ""}`.normalize("NFKC").toLowerCase();
  const terms = PUBLIC_TECHNOLOGY_MATCH_TERMS[termSlug] ?? [];
  const matchesTerm = (value: string) => terms.some((rawTerm) => {
    const term = rawTerm.normalize("NFKC").toLowerCase();
    if (/^[a-z0-9]+$/.test(term)) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(value);
    }
    return value.includes(term);
  });

  // These names also occur in products, ordinary English, and article roundups.
  // An excerpt-only mention can make an unrelated post the first result of a hub.
  if (TITLE_REQUIRED_TECHNOLOGY_TERMS.has(termSlug)) {
    if (termSlug === "spark" && /\b(?:muse|gemini) spark\b/.test(normalizedTitle)) return false;
    return matchesTerm(normalizedTitle);
  }
  return matchesTerm(text);
}

const SEARCH_ARTICLE_QUERY_GROUPS: Record<string, string[]> = {
  react: ["react", "리액트"],
  리액트: ["react", "리액트"],
  typescript: ["typescript", "타입스크립트"],
  타입스크립트: ["typescript", "타입스크립트"],
  javascript: ["javascript", "자바스크립트"],
  자바스크립트: ["javascript", "자바스크립트"],
  python: ["python", "파이썬"],
  파이썬: ["python", "파이썬"],
  kubernetes: ["kubernetes", "k8s", "쿠버네티스"],
  k8s: ["kubernetes", "k8s", "쿠버네티스"],
  쿠버네티스: ["kubernetes", "k8s", "쿠버네티스"],
  frontend: ["frontend", "front-end", "프론트엔드"],
  "front-end": ["frontend", "front-end", "프론트엔드"],
  프론트엔드: ["frontend", "front-end", "프론트엔드"],
  backend: ["backend", "back-end", "백엔드"],
  "back-end": ["backend", "back-end", "백엔드"],
  백엔드: ["backend", "back-end", "백엔드"],
  devops: ["devops", "데브옵스"],
  데브옵스: ["devops", "데브옵스"],
  database: ["database", "db", "데이터베이스"],
  db: ["database", "db", "데이터베이스"],
  데이터베이스: ["database", "db", "데이터베이스"],
  ai: ["ai", "인공지능"],
  인공지능: ["ai", "인공지능"],
  ml: ["ml", "machine-learning", "머신러닝"],
  "machine-learning": ["ml", "machine-learning", "머신러닝"],
  머신러닝: ["ml", "machine-learning", "머신러닝"],
  nextjs: ["nextjs", "next.js", "넥스트"],
  "next.js": ["nextjs", "next.js", "넥스트"],
  넥스트: ["nextjs", "next.js", "넥스트"],
  nodejs: ["nodejs", "node.js", "노드"],
  "node.js": ["nodejs", "node.js", "노드"],
  노드: ["nodejs", "node.js", "노드"],
  postgres: ["postgres", "postgresql", "포스트그레스"],
  postgresql: ["postgres", "postgresql", "포스트그레스"],
  포스트그레스: ["postgres", "postgresql", "포스트그레스"],
  server: ["server", "servers", "서버"],
  servers: ["server", "servers", "서버"],
  서버: ["server", "servers", "서버"],
  component: ["component", "components", "컴포넌트"],
  components: ["component", "components", "컴포넌트"],
  컴포넌트: ["component", "components", "컴포넌트"],
};

export function matchesPublicTechnologyFallbackQuery(
  title: string,
  excerpt: string | null,
  tags: string[] | null,
  query: string
): boolean {
  const fields = [title, excerpt ?? "", ...(tags ?? [])].map((value) => value.toLowerCase());
  const queryTerms = query.toLowerCase().split(/[\s\u00a0]+/).filter(Boolean);

  return queryTerms.every((queryTerm) => {
    const candidates = SEARCH_ARTICLE_QUERY_GROUPS[queryTerm] ?? [queryTerm];
    return candidates.some((candidate) => {
      if (/^[a-z0-9]{1,2}$/.test(candidate)) {
        const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const boundaryMatch = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
        return fields.some((field) => boundaryMatch.test(field));
      }
      return fields.some((field) => field.includes(candidate));
    });
  });
}

function matchesSearchArticlesQuery(
  row: Pick<PublicTechnologySearchRow, "title" | "excerpt" | "tags">,
  query: string
): boolean {
  return matchesPublicTechnologyFallbackQuery(row.title, row.excerpt, row.tags, query);
}

function postgrestLikePattern(value: string): string {
  const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `"*${escaped}*"`;
}

function postgrestRegexPattern(value: string): string {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const boundaryPattern = `(^${escaped}|[^a-z0-9]${escaped})([^a-z0-9]|$)`;
  return `"${boundaryPattern.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

function technologyIndexCandidateFilter(term: PublicTechnologyTermMeta): string {
  const filters = [`tags.cs.{${term.tag}}`];
  const queryTerms = term.query.toLowerCase().split(/[\s\u00a0]+/).filter(Boolean);
  const queryAliases = queryTerms.flatMap((queryTerm) => SEARCH_ARTICLE_QUERY_GROUPS[queryTerm] ?? [queryTerm]);
  if (queryAliases.length > 0) filters.push(`tags.ov.{${queryAliases.join(",")}}`);

  const textAliases = [...new Set([...queryAliases, ...(PUBLIC_TECHNOLOGY_MATCH_TERMS[term.slug] ?? [])])];
  for (const alias of textAliases) {
    if (/^[a-z0-9]{1,2}$/.test(alias)) {
      const pattern = postgrestRegexPattern(alias);
      filters.push(`title.imatch.${pattern}`, `excerpt.imatch.${pattern}`);
    } else {
      const pattern = postgrestLikePattern(alias);
      filters.push(`title.ilike.${pattern}`, `excerpt.ilike.${pattern}`);
    }
  }
  return `(${filters.join(",")})`;
}

// 검색어가 가리키는 주제와 페이지의 실제 내용을 맞추기 위해 카테고리별 설명을 따로 둔다.
// id는 수집 파이프라인이 저장하는 표준 category 값과 동일하다.
export const PUBLIC_CATEGORY_META: Record<ArticleCategory, PublicCategoryMeta> = {
  frontend: {
    label: "Frontend",
    title: "프론트엔드 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 React, 웹 플랫폼, 디자인 시스템과 프론트엔드 개발 경험에 관한 최신 글을 모았습니다.",
  },
  backend: {
    label: "Backend",
    title: "백엔드 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 서버, API, 데이터베이스와 안정적인 서비스 운영을 다루는 최신 백엔드 글을 모았습니다.",
  },
  ai_ml: {
    label: "AI / ML",
    title: "AI·머신러닝 기술 블로그 최신 글",
    description: "기업 테크 블로그에서 생성형 AI, 머신러닝 모델과 데이터 기반 제품 개발에 관한 최신 글을 모았습니다.",
  },
  devops: {
    label: "DevOps",
    title: "DevOps 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 클라우드, 인프라, 배포 자동화와 신뢰성 있는 운영에 관한 최신 글을 모았습니다.",
  },
  mobile: {
    label: "Mobile",
    title: "모바일 개발 관련 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 iOS, Android, 크로스 플랫폼과 모바일 제품 개발에 관한 최신 글을 모았습니다.",
  },
  data: {
    label: "Data",
    title: "데이터 기술 블로그 최신 글",
    description: "기업 기술 블로그에서 데이터 엔지니어링, 분석, 실험과 데이터 플랫폼에 관한 최신 글을 모았습니다.",
  },
  culture: {
    label: "Culture",
    title: "개발 문화 관련 기술 블로그 최신 글",
    description: "팀의 일하는 방식, 커리어, 협업과 기술 조직 문화에 관한 최신 글을 모았습니다.",
  },
  general: {
    label: "General",
    title: "테크 블로그 최신 글",
    description: "특정 주제로 분류되지 않은 기업 기술 블로그의 기술 소식과 개발 이야기를 모았습니다.",
  },
};

export interface PublicHubArticle {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  publishedAt: string | null;
  discoveredAt: string | null;
  category: ArticleCategory;
  tags?: string[];
  source: {
    title: string;
    slug: string;
  } | null;
}

export interface PublicCategoryHub {
  category: ArticleCategory;
  meta: PublicCategoryMeta;
  articles: PublicHubArticle[];
  lastModified: string | null;
}

export interface PublicCategoryIndexItem {
  category: ArticleCategory;
  meta: PublicCategoryMeta;
  articleCount: number;
  lastModified: string | null;
}

export interface PublicBlogHub {
  source: Source;
  slug: string;
  host: string;
  displayName: string;
  articles: PublicHubArticle[];
  categories: ArticleCategory[];
  relatedTechnologies: Array<{ term: PublicTechnologyTermMeta; articleCount: number }>;
}

export interface PublicBlogIndexItem {
  slug: string;
  displayName: string;
  host: string;
  latestArticleTitle: string | null;
  hasArticles: boolean;
  lastModified: string | null;
}

function hostFromUrl(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();
  }
}

function publicSourceDisplayName(source: Pick<Source, "title" | "site_url">): string {
  const host = hostFromUrl(source.site_url);
  if (host === "yozm.wishket.com") return "요즘IT";
  return source.title?.trim() || host;
}

function slugPart(value: string): string {
  const normalized = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "blog";
}

/**
 * UUID처럼 관리용 식별자를 URL에 노출하지 않고, 방문자가 이해할 수 있는 제목과 호스트만으로
 * 같은 소스에 언제나 같은 공개 주소를 만든다. 호스트가 함께 들어가 제목이 같은 블로그도 구분된다.
 */
export function getPublicSourceSlug(source: Pick<Source, "title" | "site_url">): string {
  const host = hostFromUrl(source.site_url);
  const title = source.title?.trim() || host;
  const titlePart = slugPart(title);
  const hostPart = slugPart(host);
  return titlePart === hostPart ? hostPart : `${titlePart}-${hostPart}`;
}

function matchesPublicSourceSlug(source: Source, requestedSlug: string): boolean {
  const publicSlug = getPublicSourceSlug(source);
  if (publicSlug === requestedSlug) return true;

  // Vercel may pass a percent-encoded dynamic path parameter through to the page.
  // Compare its decoded form too so non-ASCII slugs (for example Korean blog names)
  // resolve consistently with the URLs emitted by the sitemap and blog index.
  if (!/%[\da-f]{2}/i.test(requestedSlug)) return false;
  try {
    return publicSlug === decodeURIComponent(requestedSlug);
  } catch {
    return false;
  }
}

export function isPublicCategory(value: string): value is ArticleCategory {
  return PUBLIC_CATEGORY_IDS.includes(value as ArticleCategory);
}

function toPublicArticle(
  article: Omit<ArticleListItem, "is_read" | "is_favorite">,
  sourceSlugs: Map<string, string>
): PublicHubArticle {
  const category = isPublicCategory(article.category) ? article.category : "general";
  const sourceTitle = article.source
    ? publicSourceDisplayName({ title: article.source.title, site_url: article.source.site_url })
    : null;

  return {
    id: article.id,
    title: article.title,
    url: article.url,
    excerpt: article.excerpt,
    publishedAt: article.published_at,
    discoveredAt: article.discovered_at ?? null,
    category,
    source:
      article.source && sourceTitle
        ? {
            title: sourceTitle,
            slug: sourceSlugs.get(article.source.id) ?? getPublicSourceSlug(article.source),
          }
        : null,
  };
}

interface PublicBlogIndexRow {
  source_id: string;
  latest_article_title: string | null;
  has_articles: boolean;
  last_modified: string | null;
}

interface PublicCategoryIndexRow {
  category_id: string;
  article_count: number;
  last_modified: string | null;
}

interface PublicCategoryArticleRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  discovered_at: string | null;
  category: string;
  source_id: string;
  source_title: string | null;
  source_site_url: string;
}

export async function getPublicBlogIndex(): Promise<PublicBlogIndexItem[]> {
  const [allSources, articleIndex] = await Promise.all([
    listSources(),
    fetchCachedRpcFromSupabase<PublicBlogIndexRow[]>("get_public_blog_index", {}, {
      revalidate: 60,
      tags: ["articles", "sources"],
    }),
  ]);
  const sources = allSources.filter((source) => source.is_active);
  const latestBySource = new Map(articleIndex.map((row) => [row.source_id, row]));

  return sources
    .map((source) => {
      const latestArticle = latestBySource.get(source.id);
      return {
        slug: getPublicSourceSlug(source),
        displayName: publicSourceDisplayName(source),
        host: hostFromUrl(source.site_url),
        latestArticleTitle: latestArticle?.latest_article_title ?? null,
        hasArticles: latestArticle?.has_articles ?? false,
        lastModified: latestArticle?.last_modified ?? null,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "ko"));
}

export async function getPublicCategoryIndex(): Promise<PublicCategoryIndexItem[]> {
  const rows = await fetchCachedRpcFromSupabase<PublicCategoryIndexRow[]>("get_public_category_index", {}, {
    revalidate: 60,
    tags: ["articles", "sources"],
  });
  const byCategory = new Map(rows.map((row) => [row.category_id, row]));

  return PUBLIC_CATEGORY_IDS.flatMap((category) => {
    const row = byCategory.get(category);
    return row
      ? [{ category, meta: PUBLIC_CATEGORY_META[category], articleCount: Number(row.article_count), lastModified: row.last_modified }]
      : [];
  });
}

interface PublicTechnologyArticleRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  discovered_at: string | null;
  category: string;
  tags: string[] | null;
  source: {
    id: string;
    title: string | null;
    site_url: string;
  };
}

interface PublicTechnologySearchRow {
  id: string;
  title: string;
  url: string;
  excerpt: string | null;
  published_at: string | null;
  category: string;
  tags: string[] | null;
  source_id: string;
  source_title: string | null;
  source_site_url: string;
}

interface PublicTechnologyIndexCandidateRow {
  id: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  discovered_at: string | null;
  tags: string[] | null;
  source: {
    is_active: boolean;
  };
}

const GENERIC_PUBLIC_ARTICLE_TAGS = new Set([
  "ai_ml", "backend", "culture", "data", "devops", "frontend", "general", "mobile",
  "blog", "development", "engineering", "tech", "technology", "개발", "기술", "기술블로그",
]);

function summarizePublicTechnologyTags(articles: PublicHubArticle[], termSlug: string): PublicTechnologyTagSummary[] {
  const counts = new Map<string, { label: string; articleCount: number }>();
  for (const article of articles) {
    const articleTags = new Set(article.tags ?? []);
    for (const rawTag of articleTags) {
      const label = rawTag.normalize("NFKC").trim();
      const key = label.toLowerCase();
      if (!key || GENERIC_PUBLIC_ARTICLE_TAGS.has(key) || matchesTechnologyTermText(label, null, termSlug)) continue;
      const current = counts.get(key);
      counts.set(key, { label: current?.label ?? label, articleCount: (current?.articleCount ?? 0) + 1 });
    }
  }

  return [...counts.values()]
    .filter((item) => item.articleCount >= 2)
    .sort((a, b) => b.articleCount - a.articleCount || a.label.localeCompare(b.label, "ko"))
    .slice(0, 8);
}

export function isPublicTechnologyTerm(value: string): boolean {
  return PUBLIC_TECHNOLOGY_TERMS.some((term) => term.slug === value);
}

export async function getPublicTechnologyHub(slug: string): Promise<PublicTechnologyHub | null> {
  const term = PUBLIC_TECHNOLOGY_TERMS.find((item) => item.slug === slug);
  if (!term) return null;

  const rows = await fetchCachedFromSupabase<PublicTechnologyArticleRow[]>(
    "articles",
    {
      select: "id,title,url,excerpt,published_at,discovered_at,category,tags,source:sources!inner(id,title,site_url)",
      tags: `cs.{${term.tag}}`,
      "source.is_active": "eq.true",
      // Choose recently discovered rows before filtering so a large backlog of
      // dated articles cannot hide newly ingested sources with no publish date.
      order: "discovered_at.desc",
      limit: String(MAX_PUBLIC_TECHNOLOGY_CANDIDATES),
    },
    { revalidate: 300, tags: ["articles", "sources"] }
  );

  let articles = rows
    .filter(
      (row) =>
        row.tags?.some((tag) => tag.toLowerCase() === term.tag) &&
        matchesTechnologyTermText(row.title, row.excerpt, term.slug)
    )
    .map((row) => ({
      id: row.id,
      title: row.title,
      url: row.url,
      excerpt: row.excerpt,
      publishedAt: row.published_at,
      discoveredAt: row.discovered_at,
      category: isPublicCategory(row.category) ? row.category : "general",
      tags: row.tags ?? [],
      source: {
        title: publicSourceDisplayName(row.source),
        slug: getPublicSourceSlug(row.source),
      },
    } satisfies PublicHubArticle));

  // Three tagged matches make a term eligible for indexing, but a page with only a
  // handful of posts is a weak landing page. Fill sparse hubs with title/excerpt
  // search results from active sources, then apply the same term-text check below.
  if (articles.length < MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK) {
    const [searchRows, sources] = await Promise.all([
      fetchCachedRpcFromSupabase<PublicTechnologySearchRow[]>("search_articles", { search_query: term.query }, {
        revalidate: 300,
        tags: ["articles", "sources"],
      }),
      listSources(),
    ]);
    const activeSourceIds = new Set(sources.filter((source) => source.is_active).map((source) => source.id));
    const existingIds = new Set(articles.map((article) => article.id));
    const textMatches = searchRows
      .filter((row) => activeSourceIds.has(row.source_id) && matchesTechnologyTermText(row.title, row.excerpt, term.slug))
      .filter((row) => !existingIds.has(row.id))
      .map((row) => ({
        id: row.id,
        title: row.title,
        url: row.url,
        excerpt: row.excerpt,
        publishedAt: row.published_at,
        discoveredAt: null,
        category: isPublicCategory(row.category) ? row.category : "general",
        tags: row.tags ?? [],
        source: {
          title: publicSourceDisplayName({ title: row.source_title, site_url: row.source_site_url }),
          slug: getPublicSourceSlug({ title: row.source_title, site_url: row.source_site_url }),
        },
      } satisfies PublicHubArticle));

    articles = [...articles, ...textMatches];
  }

  // Some sources do not expose publication dates. Keep those articles fresh
  // using their discovery time without presenting that time as the publish date.
  articles = articles
    .sort((a, b) => {
      const aDate = a.publishedAt ?? a.discoveredAt;
      const bDate = b.publishedAt ?? b.discoveredAt;
      return (Date.parse(bDate ?? "") || 0) - (Date.parse(aDate ?? "") || 0);
    })
    .slice(0, MAX_PUBLIC_TECHNOLOGY_ARTICLES);

  const lastModified = articles.reduce<string | null>((latest, article) => {
    const candidate = article.discoveredAt ?? article.publishedAt;
    return candidate && (!latest || Date.parse(candidate) > Date.parse(latest)) ? candidate : latest;
  }, null);

  return {
    term,
    articles,
    sourceCount: new Set(articles.map((article) => article.source?.slug).filter(Boolean)).size,
    relatedTags: summarizePublicTechnologyTags(articles, term.slug),
    lastModified,
  };
}

const loadPublicTechnologyIndex = cache(async (): Promise<PublicTechnologyIndexItem[]> => {
  const termCandidates: Array<{
    term: PublicTechnologyTermMeta;
    taggedArticles: Array<Pick<PublicHubArticle, "id" | "title" | "excerpt" | "publishedAt" | "discoveredAt">>;
    fallbackArticles: Array<Pick<PublicHubArticle, "id" | "title" | "excerpt" | "publishedAt"> & { discoveredAt: null }>;
  }> = [];

  // Keep each Worker invocation to one no-store Supabase request per term.
  // The previous force-cache fanout turned cold cache reads into KV writes and
  // could exceed both the free daily write quota and the Worker subrequest cap.
  for (let offset = 0; offset < PUBLIC_TECHNOLOGY_TERMS.length; offset += PUBLIC_TECHNOLOGY_INDEX_QUERY_BATCH_SIZE) {
    const batch = PUBLIC_TECHNOLOGY_TERMS.slice(offset, offset + PUBLIC_TECHNOLOGY_INDEX_QUERY_BATCH_SIZE);
    const batchCandidates = await Promise.all(
      batch.map(async (term) => {
        const rows = await fetchUncachedFromSupabase<PublicTechnologyIndexCandidateRow[]>("articles", {
          select: "id,title,excerpt,published_at,discovered_at,tags,source:sources!inner(is_active)",
          "source.is_active": "eq.true",
          or: technologyIndexCandidateFilter(term),
          order: "discovered_at.desc",
          limit: String(PUBLIC_TECHNOLOGY_INDEX_CANDIDATE_LIMIT),
        });
        const activeRows = rows.filter((row) => row.source.is_active);
        const taggedArticles = activeRows
          .filter((row) => row.tags?.some((tag) => tag.toLowerCase() === term.tag))
          .slice(0, MAX_PUBLIC_TECHNOLOGY_CANDIDATES)
          .filter((row) => matchesTechnologyTermText(row.title, row.excerpt, term.slug))
          .map((row) => ({
            id: row.id,
            title: row.title,
            excerpt: row.excerpt,
            publishedAt: row.published_at,
            discoveredAt: row.discovered_at,
          }));
        const taggedIds = new Set(taggedArticles.map((article) => article.id));
        const fallbackArticles = activeRows
          .filter(
            (row) =>
              !taggedIds.has(row.id) &&
              matchesSearchArticlesQuery(row, term.query) &&
              matchesTechnologyTermText(row.title, row.excerpt, term.slug)
          )
          .sort((a, b) => (Date.parse(b.published_at ?? "") || 0) - (Date.parse(a.published_at ?? "") || 0))
          .slice(0, 200)
          .map((row) => ({
            id: row.id,
            title: row.title,
            excerpt: row.excerpt,
            publishedAt: row.published_at,
            discoveredAt: null,
          }));

        return { term, taggedArticles, fallbackArticles };
      })
    );
    termCandidates.push(...batchCandidates);
  }

  return termCandidates.flatMap(({ term, taggedArticles, fallbackArticles }) => {
    const articles = (taggedArticles.length < MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK
      ? [...taggedArticles, ...fallbackArticles]
      : taggedArticles
    )
      .sort((a, b) => {
        const aDate = a.publishedAt ?? a.discoveredAt;
        const bDate = b.publishedAt ?? b.discoveredAt;
        return (Date.parse(bDate ?? "") || 0) - (Date.parse(aDate ?? "") || 0);
      })
      .slice(0, MAX_PUBLIC_TECHNOLOGY_ARTICLES);

    if (articles.length < MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES) return [];

    const lastModified = articles.reduce<string | null>((latest, article) => {
      const candidate = article.discoveredAt ?? article.publishedAt;
      return candidate && (!latest || Date.parse(candidate) > Date.parse(latest)) ? candidate : latest;
    }, null);

    return [{ term, articleCount: articles.length, lastModified }];
  });
});

export async function getPublicTechnologyIndex(): Promise<PublicTechnologyIndexItem[]> {
  return loadPublicTechnologyIndex();
}

export async function getPublicCategoryHub(category: string): Promise<PublicCategoryHub | null> {
  if (!isPublicCategory(category)) return null;

  const [rows, sources] = await Promise.all([
    fetchCachedRpcFromSupabase<PublicCategoryArticleRow[]>("get_public_category_articles", {
      category_id: category,
      requested_limit: String(MAX_HUB_ARTICLES),
    }, { revalidate: 60, tags: ["articles", "sources"] }),
    listSources(),
  ]);
  const sourceSlugs = new Map(
    sources.filter((source) => source.is_active).map((source) => [source.id, getPublicSourceSlug(source)])
  );
  const articles = rows.map((article) => {
    const categoryId = isPublicCategory(article.category) ? article.category : "general";
    const sourceTitle = publicSourceDisplayName({
      title: article.source_title,
      site_url: article.source_site_url,
    });
    return {
      id: article.id,
      title: article.title,
      url: article.url,
      excerpt: article.excerpt,
      publishedAt: article.published_at,
      discoveredAt: article.discovered_at,
      category: categoryId,
      source: {
        title: sourceTitle,
        slug: sourceSlugs.get(article.source_id) ?? getPublicSourceSlug({
          title: article.source_title,
          site_url: article.source_site_url,
        }),
      },
    } satisfies PublicHubArticle;
  });

  const lastModified = articles.reduce<string | null>((latest, article) => {
    const candidate = article.discoveredAt ?? article.publishedAt;
    return candidate && (!latest || Date.parse(candidate) > Date.parse(latest)) ? candidate : latest;
  }, null);

  return {
    category,
    meta: PUBLIC_CATEGORY_META[category],
    articles,
    lastModified,
  };
}

export async function getPublicBlogHub(slug: string): Promise<PublicBlogHub | null> {
  const sources = (await listSources()).filter((source) => source.is_active);
  const source = sources.find((item) => matchesPublicSourceSlug(item, slug));
  if (!source) return null;

  const sourceArticles = await getCachedArticlesForSource(source.id, MAX_HUB_ARTICLES);
  const sourceSlugs = new Map(sources.map((item) => [item.id, getPublicSourceSlug(item)]));
  const articles = sourceArticles.slice(0, MAX_HUB_ARTICLES).map((article) => toPublicArticle(article, sourceSlugs));
  const categories = Array.from(
    new Set(sourceArticles.map((article) => (isPublicCategory(article.category) ? article.category : "general")))
  );
  const relatedTechnologies = await getRelatedPublicTechnologies(articles);

  return {
    source,
    slug: getPublicSourceSlug(source),
    host: hostFromUrl(source.site_url),
    displayName: publicSourceDisplayName(source),
    articles,
    categories,
    relatedTechnologies,
  };
}

async function getRelatedPublicTechnologies(
  articles: PublicHubArticle[]
): Promise<Array<{ term: PublicTechnologyTermMeta; articleCount: number }>> {
  const candidates = PUBLIC_TECHNOLOGY_TERMS
    .map((term) => ({
      term,
      articleCount: articles.filter((article) => matchesTechnologyTermText(article.title, article.excerpt, term.slug)).length,
    }))
    .filter((technology) => technology.articleCount >= 2)
    .sort((a, b) => b.articleCount - a.articleCount || a.term.label.localeCompare(b.term.label, "ko"));

  const related: Array<{ term: PublicTechnologyTermMeta; articleCount: number }> = [];
  // Validate only terms that occur in this source's recent articles. This keeps
  // blog hub requests from loading all 31 technology hubs to render at most 8 links.
  for (let offset = 0; offset < candidates.length && related.length < 8; offset += 8) {
    const batch = candidates.slice(offset, offset + 8);
    const hubs = await Promise.all(batch.map(({ term }) => getPublicTechnologyHub(term.slug)));
    batch.forEach((candidate, index) => {
      const hub = hubs[index];
      if (hub && hub.articles.length >= MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES) related.push(candidate);
    });
  }

  return related.slice(0, 8);
}
