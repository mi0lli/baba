"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface Message {
  id: string;
  role: "user" | "baba";
  text: string;
  meta?: string;
  pending?: boolean;
  done?: boolean;
}

export function ChatThread({ messages, emptyText }: { messages: Message[]; emptyText?: string }) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-8 py-10 text-center">
        <p className="text-xs font-light italic leading-relaxed tracking-wide text-muted-foreground/40">
          {emptyText}
        </p>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="baba-scroll bg-transparent flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        {messages.map((m) => (
          <div key={m.id} className={cn("flex gap-2", m.role === "user" ? "justify-end" : "justify-start")}>
            {m.role === "baba" && (
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-xs font-bold">B</div>
            )}
            <div className={cn("flex max-w-[85%] flex-col gap-1", m.role === "user" ? "items-end" : "items-start")}>
              <div className={cn("whitespace-pre-wrap rounded-xl px-3 py-2 text-sm leading-relaxed",
                m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground border border-border")}>
                {m.text}
              </div>
              {m.meta && <div className="text-[11px] text-muted-foreground">{m.meta}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
