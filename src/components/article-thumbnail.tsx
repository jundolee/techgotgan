"use client";

import Image from "next/image";
import { useState } from "react";
import { optimizableThumbnail, transformSource } from "@/lib/article-media";

export function ArticleThumbnail({ src, sizes, priority }: { src: string; sizes: string; priority: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const props = {
    src,
    alt: "",
    loading: priority ? "eager" : "lazy",
    fetchPriority: priority ? "high" : "auto",
    decoding: "async",
  } as const;

  const target = transformSource(src);
  if (failed !== src && optimizableThumbnail(target)) {
    return <Image {...props} src={target} alt="" fill sizes={sizes} quality={75} onError={() => setFailed(src)} />;
  }
  // A publisher may disallow server-side transformation. Fall back once.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt="" />;
}
