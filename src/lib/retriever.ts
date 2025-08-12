import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { CacheBackedEmbeddings } from "langchain/embeddings/cache_backed";
import { InMemoryStore } from "@langchain/core/stores";
import { SupabaseVectorStore } from "@langchain/community/vectorstores/supabase";

import { createClient } from "./supabase/server";

export async function getRetriever() {
  const supabase = await createClient();

  const underlyingEmbeddings = new GoogleGenerativeAIEmbeddings({
    model: "embedding-001",
  });

  const inMemoryStore = new InMemoryStore();
  const cacheBackedEmbeddings = CacheBackedEmbeddings.fromBytesStore(
    underlyingEmbeddings,
    inMemoryStore,
    {
      namespace: underlyingEmbeddings.model,
    }
  );

  const vectorStore = new SupabaseVectorStore(cacheBackedEmbeddings, {
    client: supabase,
    tableName: "documents",
    queryName: "match_documents",
  });

  const retriever = vectorStore.asRetriever({ k: 4 });

  return retriever;
}
