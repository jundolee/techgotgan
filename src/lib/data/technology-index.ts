import type { ArticleCategory } from "../categories";
import { SEARCH_ARTICLE_QUERY_GROUPS } from "../search-aliases";

export interface PublicTechnologyTermMeta {
  slug: string;
  label: string;
  tag: string;
  query: string;
  category: ArticleCategory;
  title: string;
  description: string;
}

export const MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES = 8;
export const MAX_PUBLIC_TECHNOLOGY_ARTICLES = 20;
export const MAX_PUBLIC_TECHNOLOGY_CANDIDATES = 100;
export const MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK = 10;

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

function postgrestLikePattern(value: string): string {
  const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `"*${escaped}*"`;
}

function postgrestRegexPattern(value: string): string {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const boundaryPattern = `(^${escaped}|[^a-z0-9]${escaped})([^a-z0-9]|$)`;
  return `"${boundaryPattern.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

export function technologyIndexCandidateFilter(term: PublicTechnologyTermMeta): string {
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
  return filters.join(",");
}

export interface PublicTechnologyIndexCandidateRow {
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

export interface TechnologySummary {
  articleCount: number;
  lastModified: string | null;
  representative: { id: string; title: string };
}

// The input is ordered by discovery time, as in getPublicTechnologyHub.
// The count describes the latest visible hub window, not the entire archive.
export function summarizeTechnology(
  term: PublicTechnologyTermMeta,
  rows: PublicTechnologyIndexCandidateRow[],
): TechnologySummary | null {
  const active = rows.filter((row) => row.source.is_active);
  const matches = (row: PublicTechnologyIndexCandidateRow) =>
    matchesTechnologyTermText(row.title, row.excerpt, term.slug);
  const tagged = active
    .filter((row) => row.tags?.some((tag) => tag.toLowerCase() === term.tag))
    .slice(0, MAX_PUBLIC_TECHNOLOGY_CANDIDATES)
    .filter(matches);
  const taggedIds = new Set(tagged.map((row) => row.id));
  const timestamp = (value: string | null) => Date.parse(value ?? "") || 0;
  const fallback = tagged.length < MIN_TAGGED_ARTICLES_BEFORE_TEXT_FALLBACK
    ? active
        .filter((row) =>
          !taggedIds.has(row.id) &&
          matchesPublicTechnologyFallbackQuery(row.title, row.excerpt, row.tags, term.query) &&
          matches(row)
        )
        .sort((a, b) => timestamp(b.published_at) - timestamp(a.published_at))
        .slice(0, 200)
        .map((row) => ({ ...row, discovered_at: null }))
    : [];
  const articles = [...tagged, ...fallback]
    .sort((a, b) => timestamp(b.published_at ?? b.discovered_at) - timestamp(a.published_at ?? a.discovered_at))
    .slice(0, MAX_PUBLIC_TECHNOLOGY_ARTICLES);
  if (articles.length < MIN_PUBLIC_TECHNOLOGY_INDEX_ARTICLES) return null;
  const lastModified = articles.reduce<string | null>((latest, article) => {
    const candidate = article.discovered_at ?? article.published_at;
    return candidate && (!latest || timestamp(candidate) > timestamp(latest)) ? candidate : latest;
  }, null);
  return {
    articleCount: articles.length,
    lastModified,
    representative: { id: articles[0].id, title: articles[0].title },
  };
}
