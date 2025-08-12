import { tool } from "@langchain/core/tools";
import { z } from "zod";

const getUserDataSchema = z.object({
  code: z.string().describe("รหัสพนักงาน"),
});

const getUserDataTool = tool(
  async ({ code }, options): Promise<string> => {
    const currentUserId = options?.metadata?.currentUserId as string;

    const res = await fetch(process.env.APP_URL + `/api/user/${code}`);
    if (res.status === 404) {
      return JSON.stringify({ error: "DATA NOT FOUND" });
    }

    const { data } = await res.json();

    // Check owner user
    const isOwner = currentUserId === data.user_id;
    if (!isOwner) {
      return JSON.stringify({ error: "FORBIDDEN" });
    }

    return JSON.stringify(data);
  },
  {
    name: "getUserData",
    description:
      "สำหรับเรียกดูข้อมูลของพนักงานตามรหัสพนักงาน และคืนค่าข้อมูลได้แก่ รหัสพนักงาน ชื่อ-สกุล เงินเดือน วันลาคงเหลือ วันที่เริ่มทำงาน และอื่นๆ",
    schema: getUserDataSchema,
  }
);

export { getUserDataTool };
