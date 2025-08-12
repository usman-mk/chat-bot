import crypto from "crypto";
import { BaseCache } from "@langchain/core/caches";
import type { Generation } from "@langchain/core/outputs";

function sha256(input: string) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export class SecureInMemoryCache extends BaseCache<Generation[]> {
  private store = new Map<string, Generation[]>();

  private makeKey(prompt: string, llmKey: string) {
    // รวมทั้ง prompt + llmKey เพื่อกันชนกันข้ามโมเดล/พารามิเตอร์
    return sha256(JSON.stringify({ prompt, llmKey }));
  }

  async lookup(prompt: string, llmKey: string) {
    return this.store.get(this.makeKey(prompt, llmKey)) ?? null;
  }

  async update(prompt: string, llmKey: string, value: Generation[]) {
    this.store.set(this.makeKey(prompt, llmKey), value);
  }

  async clear() {
    this.store.clear();
  }
}

export const secureCache = new SecureInMemoryCache();
