import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  logger.debug("[AUTH] Logout API called");

  try {
    const supabase = await createClient();

    const { error } =
      await supabase.auth.signOut();

    if (error) {
      logger.error("[AUTH] Supabase logout error", error);

      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        {
          status: 500,
        }
      );
    }

    logger.debug("[AUTH] Logout successful");

    return NextResponse.json(
      {
        success: true,
        message:
          "Logged out successfully.",
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    logger.error("[AUTH] Unexpected logout error", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unexpected logout error.",
      },
      {
        status: 500,
      }
    );
  }
}