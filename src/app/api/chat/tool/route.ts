import { NextRequest, NextResponse } from "next/server";
import { askToolWithRole } from "@/services/ai-service";

export async function POST(req: NextRequest) {
  try {
    const { deptRole, question } = await req.json();

    if (!question) {
      return NextResponse.json(
        { success: false, message: "กรุณาระบุคำถาม (question)" },
        { status: 400 }
      );
    }

    const response = await askToolWithRole(question, deptRole);

    return NextResponse.json({
      success: true,
      message: "Success",
      data: response,
    });
  } catch (err: unknown) {
    let message = "Unknown error";
    if (err instanceof Error) {
      message = err.message;
    }

    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
