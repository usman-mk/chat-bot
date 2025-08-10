import { createClient } from "@/lib/supabase/server";

/**
 * ดึงข้อมูลผู้ใช้ที่ login จาก Supabase Auth
 */
export async function getSupabaseUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    throw new Error(`Failed to get user: ${error.message}`);
  }

  return data.user;
}
