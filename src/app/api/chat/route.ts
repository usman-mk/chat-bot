import { NextRequest, NextResponse } from "next/server";
import { askChatWithRole } from "@/services/ai-service";

export async function POST(req: NextRequest) {
  try {
    const { question, userRole, deptRole } = await req.json();

    if (!question) {
      return NextResponse.json(
        { success: false, message: "กรุณาระบุคำถาม (question)" },
        { status: 400 }
      );
    }

    // กำหนด default userRole = "human"
    // กำหนด default deptRole = "hr"
    const response = await askChatWithRole(
      question,
      userRole ?? "human",
      deptRole ?? "hr"
    );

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
