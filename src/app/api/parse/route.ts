import { NextResponse } from "next/server";
import { aiParser } from "@/lib/ai/parser";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { message, contextString } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Nội dung tin nhắn không hợp lệ." },
        { status: 400 }
      );
    }

    // Call the parser to process the message via Gemini API
    const parsedData = await aiParser.parseMessage(message, contextString);

    return NextResponse.json(parsedData);
  } catch (error) {
    console.error("POST /api/parse error:", error);
    return NextResponse.json(
      { error: "Có lỗi khi xử lý dữ liệu. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
