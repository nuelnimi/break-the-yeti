import { mcpResponse } from "@/server/mcp";

export const dynamic = "force-dynamic";

const serve = (request: Request) => mcpResponse(request, request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
export { serve as GET, serve as POST, serve as DELETE };
