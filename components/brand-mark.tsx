import Link from "next/link";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  href?: string;
  className?: string;
};

export function BrandMark({ href = "/", className }: BrandMarkProps) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 32 32"
        width="28"
        height="28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="var(--primary)" />
        <path
          d="M9.5 22.5L13.6 9.5H16.2L20.3 22.5H17.8L16.95 19.6H12.85L12 22.5H9.5ZM13.45 17.55H16.35L14.9 12.6L13.45 17.55Z"
          fill="var(--primary-foreground)"
        />
        <rect
          x="21.2"
          y="10.2"
          width="2.4"
          height="12.3"
          rx="0.8"
          fill="var(--citation)"
        />
      </svg>
      <span className="font-heading text-base font-bold tracking-tight text-foreground">
        AgentHub
      </span>
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link href={href} className="inline-flex min-h-11 items-center rounded-md">
      {content}
    </Link>
  );
}
