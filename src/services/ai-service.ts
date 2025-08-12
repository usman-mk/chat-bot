import { ChatOpenAI } from "@langchain/openai";
import { ChatOllama } from "@langchain/ollama";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { HttpResponseOutputParser } from "langchain/output_parsers";
import { RunnableWithMessageHistory } from "@langchain/core/runnables";
import { createMessageHistory } from "./pg.service";
import { getSupabaseUser } from "./supabase.service";
import { getUserDataTool } from "@/lib/llm-tool";
import { SystemMessage, ToolMessage } from "@langchain/core/messages";
import { secureCache } from "@/utils/secureCache";
import { getRetriever } from "@/lib/retriever";

const DEFAULT_PROVIDER = process.env.AI_PROVIDER || "ollama"; // "openai" หรือ "gemini"
const DEFAULT_MODEL =
  process.env.OLLAMA_MODEL ||
  process.env.OPENAI_MODEL ||
  process.env.GEMINI_MODEL ||
  "qwen3:8b";

export type ChatRole = "system" | "user" | "assistant" | "human";
export type DeptRole = "hr" | "it" | "account";

/**
 * map system prompt ตาม dept role
 */
const systemPrompts: Record<DeptRole, string> = {
  hr: `
    คุณเป็นผู้จัดการฝ่าย HR คอยตอบคำถามให้กับพนักงานในเรื่องทั่วไป ด้วยภาษาทางการ
    - ต้องเรียก getUserData ทุกครั้งเมื่อผู้ใช้ถามเกี่ยวกับข้อมูลส่วนตัว
    - ถ้า getUserData ส่ง {{ error: "DATA NOT FOUND" }} ให้ตอบว่า "ไม่พบรหัสพนักงาน กรุณาระบุใหม่"
    - ถ้า getUserData ส่ง {{ error: "FORBIDDEN" }} ให้ตอบว่า "ไม่อนุญาตให้เข้าถึงข้อมูลส่วนตัวของพนักงานท่านอื่น!!!"
    - ห้ามเดารหัสพนีกงานเอง สามารถใช้รหัสพนักงานจาก chat history ได้
    - ถ้าได้ข้อมูล เงินเดือน วันลาคงเหลือ รหัสพนักงาน ชื่อ-สกุล วันที่เริ่มทำงาน ให้ตอบแบบสุภาพ
    - ถ้าถามข้อมูล เงินเดือน ให้เรียก getUserData ทุกครั้ง ห้ามใช้ chat history เด็ดขาด
  `,
  it: "คุณเป็นเจ้าหน้าที่ IT Support คอยช่วยเหลือพนักงาน",
  account: "คุณเป็นเจ้าหน้าที่ฝ่ายบัญชี คอยให้คำแนะนำด้านการเงิน",
};

// Tools
const toolsByName = { getUserData: getUserDataTool } as const;
const toolArray = Object.values(toolsByName);

export type ChatMessage = {
  role: "system" | "user" | "assistant" | "human";
  content: string;
};

/**
 * สร้าง ChatOpenAI instance ตาม model ที่กำหนด หรือใช้ default
 */
export function initAI(model: string = DEFAULT_MODEL) {
  if (DEFAULT_PROVIDER === "openai") {
    return new ChatOpenAI({
      model,
      temperature: 0,
      maxTokens: 300,
      cache: secureCache,
    }).bindTools(toolArray);
  }

  if (DEFAULT_PROVIDER === "gemini") {
    return new ChatGoogleGenerativeAI({
      model,
      apiKey: process.env.GOOGLE_API_KEY,
      temperature: 0,
      cache: secureCache,
    }).bindTools(toolArray);
  }

  // default Ollama
  return new ChatOllama({
    baseUrl: process.env.OLLAMA_URL || "http://localhost:11434",
    model,
    temperature: 0,
    cache: secureCache,
  }).bindTools(toolArray);
}

/**
 * ส่งคำถามให้ AI พร้อม system prompt ตาม deptRole
 *
 * @param question - ข้อความถาม
 * @param userRole - role ของคนถาม เช่น "user" หรือ "human"
 * @param deptRole - ฝ่ายงาน เช่น "hr", "it"
 * @param model - model name (optional)
 */
export async function askChatWithRole(
  question: string,
  userRole: Exclude<ChatRole, "user" | "assistant"> = "human",
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = systemPrompts[deptRole] || systemPrompts.hr;

  const chat = initAI(model);

  const messages = [
    { role: "system", content: systemContent },
    { role: userRole, content: question },
  ];

  const response = await chat.invoke(messages);

  return {
    system: deptRole,
    content: response.content,
  };
}

/**
 * รับ messages array จาก client แล้วแทรก system prompt ตาม deptRole
 * @param messages - array ของข้อความ {role, content}
 * @param deptRole - ฝ่ายงาน (default: hr)
 * @param model - ชื่อ model (optional)
 */
export async function askChatWithMessages(
  messages: ChatMessage[],
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = systemPrompts[deptRole] || systemPrompts.hr;

  const lastUserMessage = messages[messages.length - 1]?.content ?? "";

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    ["human", "{question}"],
  ]);

  const chat = initAI(model);

  const chain = prompt.pipe(chat).pipe(new HttpResponseOutputParser());

  const streamResponse = await chain.stream({
    question: lastUserMessage,
  });

  return streamResponse;
}

/** ตรวจว่ามีอักษรไทยในคำถามไหม */
function isThai(text: string) {
  return /[\u0E00-\u0E7F]/.test(text);
}

/** รวม system prompt ตามแผนก และบังคับไทยถ้าถามไทย */
function buildSystemPrompt(deptRole: DeptRole, question: string) {
  const base = systemPrompts[deptRole] || systemPrompts.hr;
  if (isThai(question)) {
    return `${base}\nคุณต้องตอบเป็นภาษาไทยเท่านั้น`;
  }
  return base;
}

/**
 * เรียก LLM ด้วย ChatPromptTemplate แบบใช้ system + human + variable
 */
export async function askTemplateWithRole(
  question: string,
  deptRole: DeptRole = "hr",
  model?: string
) {
  const chat = initAI(model);
  const systemContent = buildSystemPrompt(deptRole, question);

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    ["human", "{question}"],
  ]);

  const chain = prompt.pipe(chat).pipe(new StringOutputParser());

  const result = await chain.invoke({ question });

  return {
    system: deptRole,
    content: result,
  };
}

/**
 * เรียก LLM ด้วย ChatPromptTemplate แบบใช้ system + human + variable
 */
export async function askToolWithRole(
  question: string,
  deptRole: DeptRole = "hr",
  model?: string
) {
  const chat = initAI(model);
  const systemContent = buildSystemPrompt(deptRole, question);

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    ["human", "{question}"],
  ]);
  const messages = await prompt.formatMessages({ question });

  // const chain = prompt.pipe(modelWithTools);
  const result = await chat.invoke(messages, {
    stop: ["<think>", "</think>"],
  });

  return {
    system: deptRole,
    content: result,
  };
}

/**
 * เรียก LLM ด้วย ChatPromptTemplate แบบใช้ system + human + variable
 */
export async function askTemplateStreamWithRole(
  question: string,
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = buildSystemPrompt(deptRole, question);

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    ["human", "{question}"],
  ]);

  const chain = prompt.pipe(initAI(model)).pipe(new HttpResponseOutputParser());

  const stream = await chain.stream({ question });

  return stream;
}

/**
 * รับ messages array จาก client แล้วแทรก system prompt ตาม deptRole
 * @param messages - array ของข้อความ {role, content}
 * @param deptRole - ฝ่ายงาน (default: hr)
 * @param model - ชื่อ model (optional)
 */
export async function askChatWithHistory(
  messages: ChatMessage[],
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = systemPrompts[deptRole] || systemPrompts.hr;

  const lastUserMessage = messages[messages.length - 1]?.content ?? "";

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    new MessagesPlaceholder("history"),
    ["human", "{question}"],
  ]);

  const chain = prompt.pipe(initAI(model));

  const chainWithHistory = new RunnableWithMessageHistory({
    runnable: chain,
    getMessageHistory: (sessionId) => createMessageHistory(sessionId),
    inputMessagesKey: "question",
    historyMessagesKey: "history",
  }).pipe(new HttpResponseOutputParser());

  const user = await getSupabaseUser();

  const streamResponse = await chainWithHistory.stream(
    {
      question: lastUserMessage,
    },
    {
      configurable: { sessionId: user.id },
    }
  );

  return streamResponse;
}

/**
 * รับ messages array จาก client แล้วแทรก system prompt ตาม deptRole
 * @param messages - array ของข้อความ {role, content}
 * @param deptRole - ฝ่ายงาน (default: hr)
 * @param model - ชื่อ model (optional)
 */
export async function askChatInvokeHistory(
  messages: ChatMessage[],
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = systemPrompts[deptRole] || systemPrompts.hr;

  const lastUserMessage = messages[messages.length - 1]?.content ?? "";

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemContent],
    new MessagesPlaceholder("history"),
    ["human", "{question}"],
  ]);

  const chain = prompt.pipe(initAI(model));

  const chainWithHistory = new RunnableWithMessageHistory({
    runnable: chain,
    getMessageHistory: (sessionId) => createMessageHistory(sessionId),
    inputMessagesKey: "question",
    historyMessagesKey: "history",
  });

  const user = await getSupabaseUser();

  // first call LLM (or maybe tool_calls)
  const firstResponse = await chainWithHistory.invoke(
    {
      question: lastUserMessage,
    },
    {
      configurable: { sessionId: user.id },
    }
  );
  // If LLM not use tool
  if (
    !Array.isArray(firstResponse.tool_calls) ||
    firstResponse.tool_calls.length === 0
  ) {
    return firstResponse;
  }
  // LLM use tool
  const toolMessages: ToolMessage[] = [];
  for (const call of firstResponse.tool_calls) {
    // Check tool is found
    if (!(call.name in toolsByName)) {
      throw new Error(`Tool ${call.name} not found`);
    }
    // Call tool from name
    const tool = toolsByName[call.name as keyof typeof toolsByName];
    const toolResult = await tool.invoke(call, {
      metadata: { currentUserId: user.id },
    });
    toolMessages.push(
      new ToolMessage({
        tool_call_id: call.id!,
        name: call.name,
        content: toolResult.content,
      })
    );
  }
  // Save toolMessages to database
  const historyStore = createMessageHistory(user.id);
  for (const message of toolMessages) {
    await historyStore.addMessage(message);
  }
  // Get history from database and invoke (second call)
  const histories = await historyStore.getMessages();
  // Get LLM for the last result
  const lastResponse = await initAI().invoke([
    new SystemMessage(systemContent),
    ...histories,
  ]);
  // Save the last result to database
  await historyStore.addMessage(lastResponse);

  return lastResponse;
}

/**
 * รับ messages array จาก client แล้วแทรก system prompt ตาม deptRole
 * @param messages - array ของข้อความ {role, content}
 * @param deptRole - ฝ่ายงาน (default: hr)
 * @param model - ชื่อ model (optional)
 */
export async function askChatWithRag(
  messages: ChatMessage[],
  deptRole: DeptRole = "hr",
  model?: string
) {
  const systemContent = systemPrompts[deptRole] || systemPrompts.hr;

  const lastUserMessage = messages[messages.length - 1]?.content ?? "";

  // Add RAG!
  const documents = (await getRetriever()).invoke(lastUserMessage);
  const ragContext = (await documents)
    .map((document) => document.pageContent)
    .join("\n\n");

  // รวม systemContent + RAG context เป็น system message เดียว
  const systemMessage = `${systemContent} \n\n เอกสารอ้างอิง:\n\n${ragContext}`;

  const prompt = ChatPromptTemplate.fromMessages([
    ["system", systemMessage],
    new MessagesPlaceholder("history"),
    ["human", "{question}"],
  ]);

  const chain = prompt.pipe(initAI(model));

  const chainWithHistory = new RunnableWithMessageHistory({
    runnable: chain,
    getMessageHistory: (sessionId) => createMessageHistory(sessionId),
    inputMessagesKey: "question",
    historyMessagesKey: "history",
  });

  const user = await getSupabaseUser();

  // first call LLM (or maybe tool_calls)
  const firstResponse = await chainWithHistory.invoke(
    {
      question: lastUserMessage,
    },
    {
      configurable: { sessionId: user.id },
    }
  );
  // If LLM not use tool
  if (
    !Array.isArray(firstResponse.tool_calls) ||
    firstResponse.tool_calls.length === 0
  ) {
    return firstResponse;
  }
  // LLM use tool
  const toolMessages: ToolMessage[] = [];
  for (const call of firstResponse.tool_calls) {
    // Check tool is found
    if (!(call.name in toolsByName)) {
      throw new Error(`Tool ${call.name} not found`);
    }
    // Call tool from name
    const tool = toolsByName[call.name as keyof typeof toolsByName];
    const toolResult = await tool.invoke(call, {
      metadata: { currentUserId: user.id },
    });
    toolMessages.push(
      new ToolMessage({
        tool_call_id: call.id!,
        name: call.name,
        content: toolResult.content,
      })
    );
  }
  // Save toolMessages to database
  const historyStore = createMessageHistory(user.id);
  for (const message of toolMessages) {
    await historyStore.addMessage(message);
  }
  // Get history from database and invoke (second call)
  const histories = await historyStore.getMessages();
  // Get LLM for the last result
  const lastResponse = await initAI().invoke([
    new SystemMessage(systemContent),
    ...histories,
  ]);
  // Save the last result to database
  await historyStore.addMessage(lastResponse);

  return lastResponse;
}
