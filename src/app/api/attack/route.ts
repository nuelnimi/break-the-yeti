import { attackResponse } from "@/server/attack";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = (request: Request) =>
  attackResponse(request, request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
