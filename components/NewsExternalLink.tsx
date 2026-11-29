"use client";

import type { ReactNode } from "react";
import { sendNewsClick } from "@/lib/news-click-client";

export function NewsExternalLink({
  id,
  href,
  className,
  tabIndex,
  ariaHidden,
  children,
}: {
  id: string;
  href: string;
  className?: string;
  tabIndex?: number;
  ariaHidden?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      tabIndex={tabIndex}
      aria-hidden={ariaHidden ? "true" : undefined}
      onClick={() => sendNewsClick(id)}
    >
      {children}
    </a>
  );
}
