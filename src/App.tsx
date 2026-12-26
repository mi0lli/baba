"use client";

import * as React from "react";
import { ArrowUp, Check, ChevronDown, RotateCcw, UploadCloud } from "lucide-react";
import { ChatThread, type Message } from "@/components/ui/chat-thread";
import {
  FileUpload,
  type FileUploadItem,
  type FileUploadVariant,
} from "@/components/ui/be-ui-file-upload";

const MODEL_OPTIONS = [
  { label: "Big Pickle", provider: "OpenCode", id: "opencode/big-pickle", logo: "/providers/opencode.svg" },
  { label: "GPT 5.5", provider: "OpenAI", id: "kilo/openai/gpt-5.5", logo: "/providers/gpt.svg" },
  { label: "Opus 4.8", provider: "Anthropic", id: "kilo/anthropic/claude-opus-4.8", logo: "/providers/opus.svg" },
  { label: "Gemini 3.5 Flash", provider: "Google", id: "kilo/google/gemini-3.5-flash", logo: "/providers/gemini.svg" },
  { label: "Composer 2.5", provider: "Cursor", id: "kilo/openai/gpt-5.5", logo: "/providers/composer.svg" },
  { label: "GLM 5.2", provider: "Z.ai", id: "kilo/z-ai/glm-5.2", logo: "/providers/glm.svg" },
];

const variants: { id: FileUploadVariant; label: string }[] = [
  { id: "centered", label: "Centered" },
  { id: "default", label: "Row" },
];

type ModelOption = (typeof MODEL_OPTIONS)[number];

function ProviderLogo({ option }: { option: ModelOption }) {
  return (
    <img
      src={option.logo}
      alt={option.provider}
      title={option.provider}
      className={`h-4 w-4 shrink-0 object-contain ${option.label === "GPT 5.5" ? "invert" : ""}`}
    />
  );
}

export default function App() {
  const [phase, setPhase] = React.useState<"upload" | "conversation">("upload");
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [session, setSession] = React.useState<string | null>(null);
  const [activeRun, setActiveRun] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<FileUploadItem[]>([]);
  const [variant, setVariant] = React.useState<FileUploadVariant>("centered");
  const [isTest, setIsTest] = React.useState(false);
  const [model, setModel] = React.useState(MODEL_OPTIONS[0].id);
  const [modelOpen, setModelOpen] = React.useState(false);
  const [reply, setReply] = React.useState("");
  const modelRef = React.useRef<HTMLDivElement | null>(null);

  const selectedFile = items.find((i) => i.file)?.file ?? null;

  React.useEffect(() => {
    if (!modelOpen) return;
    const onDown = (e: MouseEvent) => {
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) setModelOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModelOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [modelOpen]);

  const addMsg = React.useCallback((role: "user" | "baba", text: string, meta?: string) => {
    const msg: Message = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, role, text, meta };
    setMessages((prev) => [...prev, msg]);
    return msg;
  }, []);

  const pollRun = React.useCallback(async (runId: string, babaMsgId: string) => {
    const tick = async () => {
      try {
        const res = await fetch(`/api/runs/${runId}`);
        const data = await res.json();
        if (data.error) {
          setMessages((prev) => prev.map((m) => m.id === babaMsgId ? { ...m, text: `Baba could not start: ${data.error}` } : m));
          setActiveRun(null);
          return;
        }
        if (data.sessionID) setSession(data.sessionID);
        const text = (data.text || "").trim();
        const activity: string[] = data.activity || [];
        const errors: string[] = data.errors || [];
        const alive = !!data.alive;
        const steps = activity.length ? `${activity.length} step${activity.length === 1 ? "" : "s"}` : "starting";
        const statusMeta = data.done ? `${steps} · done` : `${steps} · ${alive ? "running" : "starting"}`;

        let display = text;
        if (!display) {
          const tail = activity.slice(-6);
          if (tail.length) {
            display = tail.join("\n") + (data.done ? "" : "\n…");
          } else if (data.done) {
            display = alive ? "Baba is still starting…" : "Baba exited before reporting any steps.";
          } else {
            display = alive ? "Baba started — waiting for the first step…" : "Baba launched — waiting for the first step…";
          }
          if (errors.length) display += "\n" + errors.join("\n");
        } else if (errors.length) {
          display += "\n" + errors.join("\n");
        }

        setMessages((prev) => prev.map((m) => m.id === babaMsgId
          ? { ...m, text: display, meta: statusMeta, done: !!data.done }
          : m));

        if (data.done) {
          setActiveRun(null);
          return;
        }
        window.setTimeout(tick, 900);
      } catch {
        window.setTimeout(tick, 1200);
      }
    };
    tick();
  }, []);

  const startRun = React.useCallback(async (message: string, pdf: File | null, test: boolean) => {
    if (activeRun) return;
    if (!message.trim() && !pdf) return;

    const label = [pdf?.name, test ? "TEST" : null].filter(Boolean).join(" · ");
    addMsg("user", message.trim() || (test ? "Extract this act (test)." : "Extract this act."), label || undefined);
    const babaMsg = addMsg("baba", "Launching Baba…", "starting opencode");

    const fd = new FormData();
    fd.append("message", message.trim());
    if (session) fd.append("session", session);
    fd.append("model", model);
    fd.append("test", test ? "1" : "0");
    if (pdf) fd.append("pdf", pdf, pdf.name);

    try {
      const res = await fetch("/api/chat", { method: "POST", body: fd });
      const data = await res.json();
      if (data.runId) {
        setActiveRun(data.runId);
        pollRun(data.runId, babaMsg.id);
      } else {
        setMessages((prev) => prev.map((m) => m.id === babaMsg.id
          ? { ...m, text: `Baba could not start: ${data.error || "opencode did not launch"}`, meta: "failed to start" }
          : m));
      }
    } catch {
      setMessages((prev) => prev.map((m) => m.id === babaMsg.id
        ? { ...m, text: "Baba could not start: cannot reach the local server.", meta: "failed to start" }
        : m));
    }
  }, [activeRun, addMsg, pollRun, session, model]);

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || activeRun) return;
    const msg = isTest
      ? "This is a TEST document (not real). Extract the data and show it to me. Do NOT save or simulate."
      : "Extract the data from this act and show it to me. Do NOT fill the form yet — wait for my confirmation.";
    setModelOpen(false);
    setPhase("conversation");
    setItems([]);
    await startRun(msg, selectedFile, isTest);
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text || activeRun) return;
    setReply("");
    await startRun(text, null, isTest);
  };

  const handleReset = () => {
    if (activeRun) return;
    setMessages([]);
    setSession(null);
    setItems([]);
    setReply("");
    setModelOpen(false);
    setPhase("upload");
  };

  const modelControl = (
    <div className="relative" ref={modelRef}>
      <button
        type="button"
        disabled={!!activeRun}
        aria-label="Model"
        aria-expanded={modelOpen}
        onClick={() => setModelOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-normal text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <ProviderLogo option={MODEL_OPTIONS.find((m) => m.id === model) || MODEL_OPTIONS[0]} />
        <span className="truncate">
          {MODEL_OPTIONS.find((m) => m.id === model)?.label || "Big Pickle"}
        </span>
        <ChevronDown className={`h-3 w-3 shrink-0 text-muted-foreground/60 transition-transform duration-150 ${modelOpen ? "rotate-180" : ""}`} />
      </button>

      {modelOpen && (
        <div className="absolute left-0 top-[calc(100%+6px)] z-20 w-48 rounded-2xl border border-border bg-background p-1 shadow-xl">
          {MODEL_OPTIONS.map((m) => {
            const selected = m.id === model;
            return (
              <button
                key={m.label}
                type="button"
                onClick={() => {
                  setModel(m.id);
                  setModelOpen(false);
                }}
                data-selected={selected}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[selected=true]:text-foreground"
              >
                <ProviderLogo option={m} />
                <span className="flex-1 truncate">{m.label}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const testControl = (
    <button
      type="button"
      role="switch"
      aria-checked={isTest}
      onClick={() => setIsTest((v) => !v)}
      disabled={!!activeRun}
      className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-normal text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      data-selected={isTest}
      title="Test mode: not a real document — never save or simulate"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isTest ? "bg-foreground" : "bg-muted-foreground/40"}`} />
      {isTest ? "Test mode: ON" : "Test mode: OFF"}
    </button>
  );

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      {phase === "upload" ? (
        <div className="flex min-h-screen w-full items-center justify-center px-4 py-8">
          <div className="w-full max-w-md rounded-[2rem] border border-border bg-background p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <p className="text-sm font-semibold text-foreground">Baba · Upload act</p>
                <p className="text-xs text-muted-foreground">
                  {items.filter((item) => item.status === "success").length} of{" "}
                  {items.length} files ready
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex rounded-full border border-border bg-muted p-1">
                  {variants.map((entry) => {
                    const selected = entry.id === variant;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setVariant(entry.id)}
                        data-selected={selected}
                        className="h-7 rounded-full px-3 text-xs font-medium text-muted-foreground transition-[background-color,color,transform] duration-150 hover:text-foreground active:scale-95 data-[selected=true]:bg-background data-[selected=true]:text-foreground"
                      >
                        {entry.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:text-foreground active:scale-95"
                  aria-label="Reset upload queue"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleExtract} className="space-y-3">
              <FileUpload
                value={items}
                variant={variant}
                onValueChange={setItems}
                onFilesAdded={(added) => {
                  setItems((current) =>
                    current.map((item) =>
                      added.some((a) => a.id === item.id)
                        ? { ...item, status: "success", progress: 100 }
                        : item,
                    ),
                  );
                }}
                onRemove={() => {}}
                maxFiles={1}
                multiple={false}
                accept="application/pdf,.pdf"
                disabled={!!activeRun}
                title={variant === "centered" ? "Drop your act PDF" : "Drop act PDF"}
                description="PDF only · Baba extracts the data first"
                browseLabel="Browse"
              />

              <div className="flex items-center justify-between gap-2 rounded-[1.25rem] border border-border bg-muted/40 px-2.5 py-1.5">
                <div className="flex items-center gap-1">
                  {modelControl}
                  <span className="h-3.5 w-px bg-border/70" />
                  {testControl}
                </div>

                <button
                  type="submit"
                  disabled={!selectedFile || !!activeRun}
                  aria-label="Extract data"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex min-h-screen w-full items-center justify-center px-4 py-8">
          <div className="flex w-full max-w-xl min-h-[30rem] flex-col overflow-hidden rounded-[2rem] border border-border bg-background p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <p className="text-sm font-semibold text-foreground">Baba · Conversation</p>
                <p className="text-xs text-muted-foreground">
                  {activeRun ? "Baba is working…" : "Reply here to continue"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={!!activeRun}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  title="Upload another PDF"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  New upload
                </button>
              </div>
            </div>

            <div className="flex-1 max-h-[55vh] overflow-y-auto">
              <ChatThread
                messages={messages}
                emptyText="Upload the act PDF and click Extract data. Baba will show the extracted values here."
              />
            </div>

            <form onSubmit={handleReply} className="mt-2 rounded-[1.25rem] border border-border bg-muted/40 px-3 py-2">
              <input
                type="text"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Reply to Baba…"
                disabled={!!activeRun}
                className="w-full bg-transparent py-1 text-sm text-foreground outline-none placeholder:text-muted-foreground/60 disabled:opacity-60"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {modelControl}
                  <span className="h-3.5 w-px bg-border/70" />
                  {testControl}
                </div>
                <button
                  type="submit"
                  disabled={!!activeRun || !reply.trim()}
                  aria-label="Send reply"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
