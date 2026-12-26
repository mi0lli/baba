"use client";

import * as React from "react";
import { ArrowUp, Check, ChevronDown, RotateCcw, Square, UploadCloud } from "lucide-react";
import { ChatThread, type Message } from "@/components/ui/chat-thread";
import { FileUpload, type FileUploadItem } from "@/components/ui/be-ui-file-upload";

const MODEL_OPTIONS = [
  { label: "Big Pickle", provider: "OpenCode", id: "opencode/big-pickle", logo: "/providers/opencode.svg" },
  { label: "Auto Free", provider: "Kilo Gateway", id: "kilo/kilo-auto/free", logo: "/providers/kilo.svg" },
  { label: "GPT 5.5", provider: "OpenAI", id: "kilo/openai/gpt-5.5", logo: "/providers/gpt.svg" },
  { label: "Opus 4.8", provider: "Anthropic", id: "kilo/anthropic/claude-opus-4.8", logo: "/providers/opus.svg" },
  { label: "Gemini 3.5 Flash", provider: "Google", id: "kilo/google/gemini-3.5-flash", logo: "/providers/gemini.svg" },
  { label: "Composer 2.5", provider: "Cursor", id: "kilo/openai/gpt-5.5", logo: "/providers/composer.svg" },
  { label: "GLM 5.2", provider: "Z.ai", id: "kilo/z-ai/glm-5.2", logo: "/providers/glm.svg" },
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

const STORAGE_MODEL = "baba.model";
const STORAGE_TEST = "baba.test";

function readStoredModel(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_MODEL);
    return MODEL_OPTIONS.some((m) => m.id === saved) ? (saved as string) : MODEL_OPTIONS[0].id;
  } catch {
    return MODEL_OPTIONS[0].id;
  }
}

function readStoredTest(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_TEST) === "1";
  } catch {
    return false;
  }
}

export default function App() {
  const [phase, setPhase] = React.useState<"upload" | "conversation">("upload");
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [session, setSession] = React.useState<string | null>(null);
  const [activeRun, setActiveRun] = React.useState<string | null>(null);
  const [items, setItems] = React.useState<FileUploadItem[]>([]);
  const [isTest, setIsTest] = React.useState(readStoredTest);
  const [model, setModel] = React.useState(readStoredModel);
  const [modelOpen, setModelOpen] = React.useState(false);
  const [modelPos, setModelPos] = React.useState<{ top: number; left: number } | null>(null);
  const [reply, setReply] = React.useState("");
  const modelRef = React.useRef<HTMLDivElement | null>(null);
  const popupRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    try { window.localStorage.setItem(STORAGE_MODEL, model); } catch { /* ignore */ }
  }, [model]);

  React.useEffect(() => {
    try { window.localStorage.setItem(STORAGE_TEST, isTest ? "1" : "0"); } catch { /* ignore */ }
  }, [isTest]);

  const selectedFile = items.find((i) => i.file)?.file ?? null;

  const updateModelPos = React.useCallback(() => {
    const rect = modelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 288;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const below = rect.bottom + 320 < window.innerHeight;
    const top = below ? rect.bottom + 6 : Math.max(12, rect.top - 320);
    setModelPos({ top, left });
  }, []);

  const openModel = React.useCallback(() => {
    if (modelOpen) {
      setModelOpen(false);
      return;
    }
    updateModelPos();
    setModelOpen(true);
  }, [modelOpen, updateModelPos]);

  React.useEffect(() => {
    if (!modelOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (modelRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      setModelOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModelOpen(false);
    };
    const onMove = () => updateModelPos();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    updateModelPos();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [modelOpen, updateModelPos]);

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
        const canceled = !!data.canceled;
        const steps = activity.length ? `${activity.length} step${activity.length === 1 ? "" : "s"}` : "starting";
        const statusMeta = data.done ? `${steps} · done` : `${steps} · ${alive ? "running" : "starting"}`;

        let display = text;
        if (canceled) {
          display = "Cancelled.";
        } else if (!display) {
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
          ? { ...m, text: display, meta: canceled ? "cancelled" : statusMeta, done: !!data.done }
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

  const cancelRun = React.useCallback(async () => {
    if (!activeRun) return;
    const runId = activeRun;
    setActiveRun(null);
    try {
      await fetch(`/api/cancel/${runId}`, { method: "POST" });
    } catch {
      // The poll will clear the message if the server already finished it.
    }
  }, [activeRun]);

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
        onClick={openModel}
        className="inline-flex items-center gap-1.5 rounded-full px-1.5 py-1 text-xs font-normal text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <ProviderLogo option={MODEL_OPTIONS.find((m) => m.id === model) || MODEL_OPTIONS[0]} />
        <span className="truncate">
          {MODEL_OPTIONS.find((m) => m.id === model)?.label || "Big Pickle"}
        </span>
        <ChevronDown className={`h-3 w-3 shrink-0 text-muted-foreground/60 transition-transform duration-150 ${modelOpen ? "rotate-180" : ""}`} />
      </button>
    </div>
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
                <div className="flex rounded-full border border-border bg-muted p-1" role="group" aria-label="Test mode">
                  {[
                    { id: false, label: "Test: OFF" },
                    { id: true, label: "Test: ON" },
                  ].map((entry) => {
                    const selected = entry.id === isTest;
                    return (
                      <button
                        key={entry.id ? "on" : "off"}
                        type="button"
                        onClick={() => setIsTest(entry.id)}
                        disabled={!!activeRun}
                        data-selected={selected}
                        className="h-7 rounded-full px-3 text-xs font-medium text-muted-foreground transition-[background-color,color,transform] duration-150 hover:text-foreground active:scale-95 disabled:opacity-50 data-[selected=true]:bg-background data-[selected=true]:text-foreground"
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
                variant="centered"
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
                title="Drop your act PDF"
                description="PDF only · Baba extracts the data first"
                browseLabel="Browse"
              />

              <div className="flex items-center justify-between gap-2 rounded-[1.25rem] border border-border bg-muted/40 px-2.5 py-1.5">
                <div className="flex items-center gap-1">
                  {modelControl}
                </div>

                {activeRun ? (
                  <button
                    type="button"
                    onClick={cancelRun}
                    aria-label="Cancel extraction"
                    title="Cancel"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-destructive text-destructive-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!selectedFile}
                    aria-label="Extract data"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex min-h-screen w-full items-center justify-center px-4 py-8">
          <div className="flex h-[clamp(24rem,calc(100vh-5rem),40rem)] w-full max-w-lg flex-col overflow-hidden rounded-[2rem] border border-border bg-background p-3">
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

            <div className="baba-scroll bg-transparent min-h-0 flex-1 overflow-y-auto">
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
                </div>
                {activeRun ? (
                  <button
                    type="button"
                    onClick={cancelRun}
                    aria-label="Cancel reply"
                    title="Cancel"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-destructive text-destructive-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!reply.trim()}
                    aria-label="Send reply"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {modelOpen && modelPos && (
        <>
          <div
            className="fixed inset-0 z-40 bg-background/40 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <div
            ref={popupRef}
            role="dialog"
            aria-label="Model"
            style={{ top: modelPos.top, left: modelPos.left }}
            className="fixed z-50 w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-background p-1.5 shadow-2xl"
          >
            <div className="flex items-center justify-between px-2 pb-1 pt-1">
              <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Model
              </p>
              <button
                type="button"
                aria-label="Close model popup"
                onClick={() => setModelOpen(false)}
                className="grid h-6 w-6 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-180" />
              </button>
            </div>
            <div className="flex flex-col gap-0.5">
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
                    className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[selected=true]:bg-muted data-[selected=true]:text-foreground"
                  >
                    <ProviderLogo option={m} />
                    <span className="flex-1 truncate">{m.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
