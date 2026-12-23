import { NextResponse } from "next/server";
import { errorResponse, getAuthUser } from "@/lib/api-utils";
import { createCustomColorScheme, listStoredColorSchemes } from "@/services/colorSchemes";

export async function GET() {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }
    return NextResponse.json(await listStoredColorSchemes(), {
        headers: { "Cache-Control": "no-store" },
    });
}

export async function POST(request: Request) {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }
    const payload = await request.json();
    try {
        const created = await createCustomColorScheme({
            label: typeof payload.label === "string" ? payload.label : "",
            sourceId: typeof payload.sourceId === "string" ? payload.sourceId : undefined,
        });
        return NextResponse.json(created, { status: 201 });
    } catch (error) {
        const message = error instanceof Error ? error.message : "failed to create color scheme";
        return errorResponse(message, 400);
    }
}
