import { NextRequest, NextResponse } from "next/server";
import { askChatInvokeHistory } from "@/services/ai-service";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages = body.messages ?? [];

    const response = await askChatInvokeHistory(messages);

    return NextResponse.json(response.content);
  } catch (err: unknown) {
    let message = "Unknown error";
    if (err instanceof Error) {
      message = err.message;
    }

    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
