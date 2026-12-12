"use client";

import { useState } from "react";
import { ChevronsUpDown, LogOut, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type UserMenuProps = {
  email: string;
};

export default function UserMenu({ email }: UserMenuProps) {
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
      });

      const contentType = response.headers.get("content-type") || "";

      let data: {
        success?: boolean;
        error?: string;
        message?: string;
      } = {};

      if (contentType.includes("application/json")) {
        data = await response.json();
      } else {
        await response.text();
        logger.error("[AUTH] Logout API returned non-JSON response", undefined, {
          status: response.status,
        });
        throw new Error(
          `Logout endpoint returned an unexpected response (${response.status}).`
        );
      }

      if (!response.ok) {
        throw new Error(data.error || "Unable to log out.");
      }

      window.location.replace("/login");
    } catch (error) {
      logger.error("[AUTH] Logout error", error);
      setLoggingOut(false);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to log out. Please try again."
      );
    }
  }

  const initial = email?.trim().charAt(0).toUpperCase() || "U";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="flex min-h-11 w-full items-center gap-2.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-left transition hover:bg-muted"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
            {initial}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
            {email}
          </span>
          <ChevronsUpDown
            size={15}
            strokeWidth={1.75}
            className="shrink-0 text-muted-foreground"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" side="top" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="text-xs text-muted-foreground">Signed in as</p>
          <p className="mt-0.5 truncate text-xs font-medium text-popover-foreground">
            {email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={loggingOut}
          onSelect={(event) => {
            event.preventDefault();
            void handleLogout();
          }}
          className="min-h-10 cursor-pointer"
        >
          {loggingOut ? (
            <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
          ) : (
            <LogOut size={15} strokeWidth={1.75} />
          )}
          <span>{loggingOut ? "Logging out..." : "Log out"}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
