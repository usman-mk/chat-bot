"use client";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

import { ChatSidebar } from "./chat-sidebar";
import { ChatContent } from "./chat-content";

function ChatApp({ email }: { email: string }) {
  return (
    <SidebarProvider>
      <ChatSidebar email={email} />
      <SidebarInset>
        <ChatContent />
      </SidebarInset>
    </SidebarProvider>
  );
}

export { ChatApp };
