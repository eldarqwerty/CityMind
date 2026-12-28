"use client";
import { useEffect, useRef, useState } from "react";

/** Heavy parts of a long page start only when the reader comes close to them. */
export function useSeen<T extends HTMLElement>(margin = "300px") {
  const ref = useRef<T>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); o.disconnect(); } }, { rootMargin: margin });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, [margin]);
  return [ref, seen] as const;
}
