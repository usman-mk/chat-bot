import { DirectoryLoader } from "langchain/document_loaders/fs/directory";
import { TextLoader } from "langchain/document_loaders/fs/text";
import { CSVLoader } from "@langchain/community/document_loaders/fs/csv";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { SupabaseVectorStore } from "@langchain/community/vectorstores/supabase";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";

import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const rawDocs = await new DirectoryLoader("./data", {
    ".txt": (path) => new TextLoader(path),
    ".csv": (path) => new CSVLoader(path),
  }).load();

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 300,
    chunkOverlap: 40,
    separators: ["\n"],
  });
  const chunk = await splitter.splitDocuments(rawDocs);

  const supabase = await createClient();

  const vectorStore = new SupabaseVectorStore(
    new GoogleGenerativeAIEmbeddings({ model: "embedding-001" }),
    {
      client: supabase,
      tableName: "documents",
    }
  );

  await vectorStore.addDocuments(chunk);

  return NextResponse.json({
    success: true,
    message: "Successfully",
    data: { length: chunk.length },
  });
}
