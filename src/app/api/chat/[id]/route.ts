import { NextRequest, NextResponse } from "next/server";
import { askTemplateWithRole } from "@/services/ai-service";

interface Params {
  id: string;
}

export async function POST(req: NextRequest, { params }: { params: Params }) {
  try {
    const { deptRole, question } = await req.json();
    const { id } = params;

    if (!question) {
      return NextResponse.json(
        { success: false, message: "กรุณาระบุคำถาม (question) => " + id },
        { status: 400 }
      );
    }

    const response = await askTemplateWithRole(question, deptRole);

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
