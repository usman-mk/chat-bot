import { NextRequest, NextResponse } from "next/server";
import { askTemplateStreamWithRole } from "@/services/ai-service";

export async function POST(req: NextRequest) {
  try {
    const { deptRole, question } = await req.json();

    const response = await askTemplateStreamWithRole(question, deptRole);

    return new NextResponse(response, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (err: unknown) {
    let message = "Unknown error";
    if (err instanceof Error) {
      message = err.message;
    }

    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
