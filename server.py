"""Local ChatGPT-like UI for the Baba E-Timbre agent.

Runs OpenCode CLI (`opencode run --agent baba --auto --format json`) in the
background when you send a message or attach a PDF.
"""
import json
import os
import re
import subprocess
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs

CLI = r"C:\Users\pc\AppData\Roaming\ai.opencode.desktop\cli\2.4.4-x64\opencode-cli.exe"
BASE = Path(r"C:\Users\pc\baba-ui")
DIST = BASE / "dist"
UPLOADS = Path(r"C:\Users\pc\AppData\Local\Temp\opencode\baba-ui\uploads")
RUNS = BASE / "runs"
INDEX = DIST / "index.html"
UPLOADS.mkdir(parents=True, exist_ok=True)
RUNS.mkdir(parents=True, exist_ok=True)

LOCK = threading.Lock()
PROCS = {}
SESSIONS_FILE = BASE / "sessions.json"


def describe_activity(part):
    """Turn an opencode JSON event into a short human-readable status line."""
    tool = part.get("tool") or part.get("toolName") or ""
    state = part.get("state") or {}
    inp = state.get("input") or {}
    if tool == "shell":
        cmd = str(inp.get("command") or "").strip()
        lines = [ln.strip() for ln in cmd.splitlines() if ln.strip() and not ln.strip().startswith("@'")]
        short = (lines[0] if lines else "command")[:90]
        return f"Running shell: {short}"
    if tool == "read":
        return f"Reading {os.path.basename(str(inp.get('path') or 'file'))}"
    if tool == "edit" or tool == "write":
        return f"{tool.capitalize()} {os.path.basename(str(inp.get('filePath') or inp.get('path') or 'file'))}"
    if tool:
        detail = ", ".join(list(inp.keys())[:3])
        return f"Using {tool}" + (f" ({detail})" if detail else "")
    return ""


def mark_stale_runs():
    """Runs left unfinished by a server restart can never finish on their own."""
    for meta_path in RUNS.glob("*.meta.json"):
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            if not meta.get("done"):
                meta["done"] = True
                meta["interrupted"] = True
                meta["finished"] = time.time()
                meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
        except Exception:
            pass


def load_sessions():
    try:
        return json.loads(SESSIONS_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_sessions(data):
    with LOCK:
        SESSIONS_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def safe_name(name):
    return re.sub(r'[^\w\u0600-\u06FF.\- ]', '_', os.path.basename(name or "acte.pdf"))[:120]


def start_run(prompt, session_id=None, pdf_path=None, model=None):
    run_id = uuid.uuid4().hex[:12]
    out_path = RUNS / (run_id + ".ndjson")
    cmd = [CLI, "run", "--agent", "baba", "--auto", "--format", "json"]
    if model:
        cmd += ["--model", model]
    if session_id:
        cmd += ["--session", session_id]
    cmd += [prompt]
    with out_path.open("wb") as log:
        proc = subprocess.Popen(
            cmd, stdout=log, stderr=subprocess.STDOUT,
            cwd=str(BASE), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    PROCS[run_id] = proc
    meta = {
        "runId": run_id, "prompt": prompt, "session": session_id,
        "pdf": pdf_path, "started": time.time(), "pid": proc.pid, "done": False,
        "model": model,
    }
    (RUNS / (run_id + ".meta.json")).write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    threading.Thread(target=wait_and_record, args=(proc, run_id, pdf_path), daemon=True).start()
    return meta


def wait_and_record(proc, run_id, pdf_path):
    proc.wait()
    PROCS.pop(run_id, None)
    sid = None
    meta_path = RUNS / (run_id + ".meta.json")
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("canceled"):
            meta["done"] = True
            meta["finished"] = time.time()
            meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
            return
        for line in (RUNS / (run_id + ".ndjson")).read_text(encoding="utf-8", errors="replace").splitlines():
            try:
                obj = json.loads(line)
                if obj.get("sessionID"):
                    sid = obj["sessionID"]
            except Exception:
                pass
        meta["done"] = True
        meta["finished"] = time.time()
        meta["sessionID"] = sid or meta.get("session")
        meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
        if sid:
            sessions = load_sessions()
            sessions[sid] = {
                "title": (meta.get("prompt") or "New chat")[:80],
                "pdf": pdf_path, "updated": time.time(),
            }
            save_sessions(sessions)
    except Exception:
        pass


def cancel_run(run_id):
    """Terminate a running opencode process and mark its run canceled."""
    proc = PROCS.get(run_id)
    if not proc or proc.poll() is not None:
        return False
    meta_path = RUNS / (run_id + ".meta.json")
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        meta["canceled"] = True
        meta["done"] = True
        meta["finished"] = time.time()
        meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass
    try:
        proc.terminate()
    except Exception:
        pass
    return True


def read_run(run_id):
    meta_path = RUNS / (run_id + ".meta.json")
    if not meta_path.exists():
        return None
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    parts, errors, tools, activity = [], [], [], []
    ndjson = RUNS / (run_id + ".ndjson")
    for line in ndjson.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            obj = json.loads(line)
        except Exception:
            continue
        typ = obj.get("type")
        part = obj.get("part") or {}
        if typ == "step_start":
            if not activity:
                activity.append("Baba started — thinking…")
        elif typ == "text" and part.get("text"):
            parts.append(part["text"])
        elif typ == "tool_use" or part.get("type") == "tool-invocation":
            t = part.get("toolName") or part.get("tool") or "tool"
            tools.append(t)
            desc = describe_activity(part)
            if desc:
                activity.append(desc)
        elif typ == "error":
            errors.append(str(obj.get("error") or part.get("error") or "Error"))
    if meta.get("interrupted"):
        errors.append("Run interrupted (server restarted). Send the PDF again.")
    if meta.get("canceled"):
        errors.append("Cancelled by user.")
    proc = PROCS.get(run_id)
    alive = bool(proc and proc.poll() is None)
    return {
        "runId": run_id, "done": meta.get("done", False),
        "sessionID": meta.get("sessionID"), "prompt": meta.get("prompt"),
        "pdf": meta.get("pdf"), "text": "\n".join(parts),
        "errors": errors, "tools": tools, "activity": activity,
        "started": meta.get("started"), "alive": alive,
        "model": meta.get("model"), "canceled": bool(meta.get("canceled")),
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path, ctype):
        body = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in ("/", "/index.html"):
            return self.send_file(INDEX, "text/html; charset=utf-8")
        if u.path == "/api/sessions":
            return self.send_json({"sessions": load_sessions()})
        if u.path.startswith("/api/runs/"):
            rid = u.path.split("/")[-1]
            data = read_run(rid)
            return self.send_json(data or {"error": "not found"}, 200 if data else 404)
        # Serve static assets from dist/
        rel = u.path.lstrip("/")
        if rel:
            candidate = DIST / rel
            try:
                candidate.resolve().relative_to(DIST.resolve())
            except Exception:
                candidate = None
            if candidate and candidate.is_file():
                ctype = "text/plain; charset=utf-8"
                if candidate.suffix == ".js":
                    ctype = "application/javascript; charset=utf-8"
                elif candidate.suffix == ".css":
                    ctype = "text/css; charset=utf-8"
                elif candidate.suffix == ".html":
                    ctype = "text/html; charset=utf-8"
                elif candidate.suffix == ".svg":
                    ctype = "image/svg+xml"
                elif candidate.suffix == ".png":
                    ctype = "image/png"
                elif candidate.suffix == ".jpg" or candidate.suffix == ".jpeg":
                    ctype = "image/jpeg"
                elif candidate.suffix == ".ico":
                    ctype = "image/x-icon"
                elif candidate.suffix == ".json":
                    ctype = "application/json; charset=utf-8"
                elif candidate.suffix == ".woff2":
                    ctype = "font/woff2"
                return self.send_file(candidate, ctype)
        self.send_json({"error": "not found"}, 404)

    def do_POST(self):
        u = urlparse(self.path)
        if u.path.startswith("/api/cancel/"):
            rid = u.path.split("/")[-1]
            try:
                meta = json.loads((RUNS / (rid + ".meta.json")).read_text(encoding="utf-8"))
                canceled = bool(meta.get("canceled"))
            except Exception:
                canceled = False
            return self.send_json({"ok": cancel_run(rid), "canceled": canceled})
        if u.path != "/api/chat":
            return self.send_json({"error": "not found"}, 404)
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        ctype = self.headers.get("Content-Type", "")
        session_id, message, pdf_path, pdf_name, model, is_test = None, "", None, None, None, False
        if "multipart/form-data" in ctype:
            boundary = re.search(r'boundary=(?:"([^"]+)"|([^;]+))', ctype)
            b = (boundary.group(1) or boundary.group(2)).strip().encode() if boundary else b""
            for part in raw.split(b"--" + b):
                if not part.strip():
                    continue
                head, _, content = part.partition(b"\r\n\r\n")
                content = content.rstrip(b"\r\n")
                try:
                    head_s = head.decode("utf-8", "replace")
                except Exception:
                    continue
                nm = re.search(r'name="([^"]+)"', head_s)
                fn = re.search(r'filename="([^"]*)"', head_s)
                if not nm:
                    continue
                field = nm.group(1)
                if field == "session":
                    session_id = content.decode("utf-8", "replace").strip() or None
                elif field == "message":
                    message = content.decode("utf-8", "replace").strip()
                elif field == "model":
                    model = content.decode("utf-8", "replace").strip() or None
                elif field == "test":
                    is_test = content.decode("utf-8", "replace").strip() in ("1", "true", "yes", "on")
                elif field == "pdf" and fn and fn.group(1) and content:
                    pdf_name = safe_name(fn.group(1))
                    dest = UPLOADS / (uuid.uuid4().hex[:8] + "_" + pdf_name)
                    dest.write_bytes(content)
                    pdf_path = str(dest)
        else:
            try:
                data = json.loads(raw.decode("utf-8") or "{}")
                session_id = data.get("session") or None
                message = (data.get("message") or "").strip()
                model = data.get("model") or None
                is_test = bool(data.get("test"))
            except Exception:
                pass

        if not message and not pdf_path:
            message = "I want to register a new act."

        if pdf_path:
            test_note = (
                "\nIMPORTANT: THIS IS A TEST (not a real document). Never click Sauvegarder and never click Simuler."
                if is_test else
                ""
            )
            prompt = (
                f"PDF to extract the act info from: {pdf_path}\n"
                f"{message}{test_note}\n\n"
                "FIRST STEP ONLY: extract the data from this PDF and show me all extracted values clearly "
                "(document type, date, amount, N° Répertoire, N° Case, N° Folio, and each party's full details). "
                "Flag anything ambiguous. Do NOT fill the form yet — wait for my confirmation after showing the data."
            ).strip()
        else:
            prompt = message
            if is_test:
                prompt += "\n\nIMPORTANT: THIS IS A TEST (not a real document). Never click Sauvegarder and never click Simuler."
        try:
            meta = start_run(prompt, session_id=session_id, pdf_path=pdf_path, model=model)
        except Exception as exc:
            return self.send_json({"error": f"Could not start opencode: {exc}"}, 500)
        return self.send_json({"runId": meta["runId"], "pdf": pdf_name, "session": session_id, "started": True})


if __name__ == "__main__":
    mark_stale_runs()
    host, port = "127.0.0.1", 8765
    print(f"Baba UI running at http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
