import { NextResponse } from "next/server";
import { errorResponse, getAuthUser } from "@/lib/api-utils";
import {
    deleteCustomColorScheme,
    resetBuiltinColorScheme,
    updateStoredColorScheme,
} from "@/services/colorSchemes";

type RouteProps = {
    params: Promise<{ schemeId: string }>;
};

export async function PUT(request: Request, { params }: RouteProps) {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }
    const { schemeId } = await params;
    const payload = await request.json();
    try {
        if (payload.reset === true) {
            return NextResponse.json(await resetBuiltinColorScheme(schemeId));
        }
        const updated = await updateStoredColorScheme(schemeId, {
            label: typeof payload.label === "string" ? payload.label : undefined,
            description: typeof payload.description === "string" ? payload.description : undefined,
            tokens: payload.tokens,
        });
        return NextResponse.json(updated);
    } catch (error) {
        const message = error instanceof Error ? error.message : "failed to update color scheme";
        const status = message.includes("not found") ? 404 : 400;
        return errorResponse(message, status);
    }
}

export async function DELETE(_request: Request, { params }: RouteProps) {
    const user = await getAuthUser();
    if (!user) {
        return errorResponse("unauthorized", 401);
    }
    const { schemeId } = await params;
    try {
        await deleteCustomColorScheme(schemeId);
        return NextResponse.json({ ok: true });
    } catch (error) {
        const message = error instanceof Error ? error.message : "failed to delete color scheme";
        const status = message.includes("not found") ? 404 : 400;
        return errorResponse(message, status);
    }
}
