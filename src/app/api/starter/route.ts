import { starterResponse } from "@/server/starter";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => starterResponse(request, request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
