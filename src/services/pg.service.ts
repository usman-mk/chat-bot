import { PostgresChatMessageHistory } from "@langchain/community/stores/message/postgres";
import pg from "pg";

// ใช้ Singleton pool เดียวทั้งแอพ
let _pool: pg.Pool | null = null;

export function getPgPool() {
  if (_pool) return _pool;

  const {
    PG_HOST,
    PG_PORT,
    PG_USER,
    PG_PASS,
    PG_NAME,
    PG_SSL, // optional: "true"/"false"
  } = process.env;

  if (!PG_HOST || !PG_PORT || !PG_USER || !PG_NAME) {
    throw new Error(
      "Postgres ENV not set: PG_HOST, PG_PORT, PG_USER, PG_NAME are required."
    );
  }

  _pool = new pg.Pool({
    host: PG_HOST,
    port: Number(PG_PORT),
    user: PG_USER,
    password: PG_PASS,
    database: PG_NAME,
    ssl: PG_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    max: 10, // ปรับตามโหลด
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  // (ทางเลือก) log error จาก pool
  _pool.on("error", (err) => {
    console.error("[PG POOL ERROR]", err);
  });

  return _pool;
}

// ห่อการสร้าง History ให้เป็นฟังก์ชันใช้ซ้ำ
export function createMessageHistory(sessionId: string, tableName = "chat_histories") {
  const pool = getPgPool();
  return new PostgresChatMessageHistory({
    sessionId,
    tableName,
    pool,
  });
}

export async function closePgPool() {
  if (_pool) {
    await _pool.end();
    _pool = null;
  }
}
