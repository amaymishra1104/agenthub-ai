import { cn } from "@/lib/utils";
import { getAgentAvatarColor, getAgentInitials } from "@/lib/agent-avatar";

type AgentAvatarProps = {
  id: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
};

const SIZE_CLASSES = {
  xs: "h-6 w-6 text-[11px] rounded-[6px]",
  sm: "h-8 w-8 text-xs rounded-[8px]",
  md: "h-10 w-10 text-sm rounded-[8px]",
  lg: "h-12 w-12 text-base rounded-[10px]",
};

export function AgentAvatar({
  id,
  name,
  size = "md",
  className,
}: AgentAvatarProps) {
  const bgColor = getAgentAvatarColor(id);
  const initials = getAgentInitials(name);

  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: bgColor, color: "var(--avatar-foreground)" }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-heading font-semibold select-none",
        SIZE_CLASSES[size],
        className
      )}
    >
      {initials}
    </span>
  );
}
