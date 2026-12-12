"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ChevronDown,
  LogOut,
} from "lucide-react";
import { logger } from "@/lib/logger";

type UserMenuProps = {
  email: string;
};

export default function UserMenu({
  email,
}: UserMenuProps) {
  const [
    open,
    setOpen,
  ] = useState(false);

  const [
    loggingOut,
    setLoggingOut,
  ] = useState(false);

  const menuRef =
    useRef<HTMLDivElement>(null);

  // ========================================
  // CLOSE MENU WHEN CLICKING OUTSIDE
  // ========================================

  useEffect(() => {
    function handleOutsideClick(
      event: MouseEvent
    ) {
      if (
        menuRef.current &&
        !menuRef.current.contains(
          event.target as Node
        )
      ) {
        setOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };
  }, []);

  // ========================================
  // LOGOUT
  // ========================================

  async function handleLogout() {
    if (loggingOut) {
      return;
    }

    setLoggingOut(true);

    try {
      const response =
        await fetch(
          "/api/auth/logout",
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
            },
            credentials: "include",
          }
        );

      // ======================================
      // READ RESPONSE SAFELY
      // ======================================

      const contentType =
        response.headers.get(
          "content-type"
        ) || "";

      let data: {
        success?: boolean;
        error?: string;
        message?: string;
      } = {};

      if (
        contentType.includes(
          "application/json"
        )
      ) {
        data =
          await response.json();
      } else {
        await response.text();

        logger.error(
          "[AUTH] Logout API returned non-JSON response",
          undefined,
          { status: response.status }
        );

        throw new Error(
          `Logout endpoint returned an unexpected response (${response.status}).`
        );
      }

      // ======================================
      // HANDLE API ERROR
      // ======================================

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Unable to log out."
        );
      }

      // ======================================
      // REDIRECT
      // ======================================

      window.location.replace(
        "/login"
      );
    } catch (error) {
      logger.error(
        "[AUTH] Logout error",
        error
      );

      setLoggingOut(false);

      alert(
        error instanceof Error
          ? error.message
          : "Unable to log out. Please try again."
      );
    }
  }

  // ========================================
  // AVATAR INITIAL
  // ========================================

  const initial =
    email
      ?.trim()
      .charAt(0)
      .toUpperCase() || "U";

  // ========================================
  // UI
  // ========================================

  return (
    <div
      ref={menuRef}
      className="relative"
    >
      {/* ==================================
          PROFILE BUTTON
      ================================== */}

      <button
        type="button"
        onClick={() =>
          setOpen(
            (current) =>
              !current
          )
        }
        aria-label="Open profile menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5 shadow-sm transition hover:border-ring/50 hover:bg-muted"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
          {initial}
        </span>

        <ChevronDown
          size={15}
          strokeWidth={1.75}
          className={`text-muted-foreground transition-transform ${
            open
              ? "rotate-180"
              : ""
          }`}
        />
      </button>

      {/* ==================================
          DROPDOWN
      ================================== */}

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">

          {/* User information */}

          <div className="border-b border-border px-4 py-4">
            <div className="flex items-center gap-3">

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground">
                {initial}
              </div>

              <div className="min-w-0">

                <p className="text-xs font-medium text-muted-foreground">
                  Signed in as
                </p>

                <p className="mt-1 truncate text-sm font-medium text-popover-foreground">
                  {email}
                </p>

              </div>

            </div>
          </div>

          {/* Logout */}

          <div className="p-2">

            <button
              type="button"
              disabled={
                loggingOut
              }
              onClick={
                handleLogout
              }
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50"
            >

              {loggingOut ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-destructive/30 border-t-destructive" />
              ) : (
                <LogOut
                  size={17}
                  strokeWidth={1.75}
                />
              )}

              <span>
                {loggingOut
                  ? "Logging out..."
                  : "Logout"}
              </span>

            </button>

          </div>

        </div>
      )}

    </div>
  );
}