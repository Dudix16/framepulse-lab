#!/usr/bin/env python3
"""A deliberately limited QA worker for a dedicated Android Linux environment.

Uses a private GitHub repository as a two-file mailbox. Never executes shell
commands, downloads executable code, accesses Android data, or opens a listener.
"""
import base64
import getpass
import json
import os
import platform
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

CONFIG_DIR = Path.home() / ".framepulse-agent"
CONFIG_PATH = CONFIG_DIR / "config.json"
STATE_PATH = CONFIG_DIR / "last-job"
OWNER = "Dudix16"
JOB_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
POLL_SECONDS = 30
MAX_API_BYTES = 65536

def write_private(path, value):
    CONFIG_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    CONFIG_DIR.chmod(0o700)
    temp = path.with_suffix(".tmp")
    fd = os.open(str(temp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(value)
    temp.chmod(0o600)
    temp.replace(path)

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class Mailbox:
    def __init__(self, repo, token):
        if not re.fullmatch(r"Dudix16/[A-Za-z0-9_.-]{1,100}", repo):
            raise ValueError("Use a dedicated private repository under Dudix16.")
        if not token or len(token) > 512:
            raise ValueError("Missing or invalid access token.")
        self.base = "https://api.github.com/repos/" + repo
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect())

    def request(self, method, path="", body=None, missing_ok=False):
        if path not in ("", "/contents/job.json", "/contents/result.json"):
            raise ValueError("Unsupported API path.")
        data = None if body is None else json.dumps(body).encode("utf-8")
        req = urllib.request.Request(self.base+path, data=data, method=method, headers={
            "Accept": "application/vnd.github+json",
            "Authorization": "Bearer " + self.token,
            "User-Agent": "FramePulse-Android-QA/1.0",
            "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        try:
            with self.opener.open(req, timeout=20) as resp:
                response = resp.read(MAX_API_BYTES + 1)
        except urllib.error.HTTPError as e:
            if e.code == 404 and missing_ok:
                return None
            raise RuntimeError("GitHub returned HTTP " + str(e.code)) from None
        if len(response)>MAX_API_BYTES:
            raise RuntimeError("Mailbox response is too large.")
        return json.loads(response)

    def verify_private(self):
        metadata = self.request("GET")
        if metadata.get("private") is not True:
            raise RuntimeError("Refusing to use a public repository for device jobs.")

    def read_job(self):
        obj = self.request("GET", "/contents/job.json", missing_ok=True)
        if obj is None:
            return None
        if obj.get("encoding") != "base64" or obj.get("size", 0) > 2048:
            raise RuntimeError("Invalid job format or size.")
        return json.loads(base64.b64decode(obj["content"]).decode("utf-8"))

    def write_result(self, result):
        previous = self.request("GET", "/contents/result.json", missing_ok=True)
        body = {"message": "QA device job result", "content": base64.b64encode(
             (json.dumps(result, indent=2)+"\n").encode("utf-8")).decode("ascii")}
        if previous is not None:
            body["sha"] = previous["sha"]
        self.request("PUT", "/contents/result.json", body)

def execute(job):
    if not isinstance(job, dict) or set(job) != {"id", "task"}:
        raise ValueError("Job must contain exactly id and task.")
    job_id, task = job["id"], job["task"]
    if not isinstance(job_id,str) or not JOB_RE.fullmatch(job_id):
        raise ValueError("Invalid job ID.")
    if task == "ping":
        result = {"message": "pong"}
    elif task == "runtime_info":
        result = {"architecture": platform.machine(), "python": platform.python_version()}
    elif task == "self_test":
        # Fixed, built-in test; never downloads or executes remote code.
        times = [10, 10, 20, 40]
        fps = 1000 / (sum(times) / len(times))
        slow = sum(x > 2000/60 for x in times)
        assert fps == 50 and slow == 1
        result = {"fixture": "synthetic", "expected_fps": 50, "actual_fps": fps, "slow_frames": slow}
    else:
        raise ValueError("Task is not on the allowlist.")
    return {"id": job_id, "task": task, "status": "ok", "result": result,
            "completed_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}

def setup():
    print("Use a dedicated PRIVATE GitHub repository.")
    print("Use a fine-grained token limited to that repository (Contents read/write).")
    print("Do not paste the token into ChatGPT, a public file, or a terminal command.")
    repo = sys.argv[1].strip() if len(sys.argv) > 1 else input("Private repository (Dudix16/name): ").strip()
    if not re.fullmatch(r"Dudix16/[A-Za-z0-9_.-]{1,100}", repo):
        raise ValueError("Use a dedicated private repository under Dudix16.")
    print("Mailbox: " + repo)
    while True:
        token = getpass.getpass("GitHub token (hidden): ").strip()
        if not token:
            print("No token was entered. Paste it now, then press Enter once.")
            continue
        if not token.startswith("github_pat_"):
            print("Use a new fine-grained GitHub token from Settings.")
            continue
        try:
            box = Mailbox(repo, token)
            box.verify_private()
        except (ValueError, RuntimeError, OSError, urllib.error.URLError) as err:
            print("Connection failed: " + str(err) + ". Check token and repository permissions, or Ctrl+C to stop.")
            continue
        write_private(CONFIG_PATH, json.dumps({"repo":repo,"token":token}))
        print("Private mailbox verified. Starting worker...")
        return box

def main():
    if CONFIG_PATH.exists():
        cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        box = Mailbox(cfg["repo"],cfg["token"])
    else:
        box = setup()
    box.verify_private()
    print("Worker ready. Ctrl+C stops it. No incoming network port.")
    previous = STATE_PATH.read_text().strip() if STATE_PATH.exists() else ""
    while True:
        try:
            box.verify_private()
            job = box.read_job()
            if isinstance(job, dict) and job.get("id") != previous:
                result = execute(job)
                box.write_result(result)
                previous = result["id"]
                write_private(STATE_PATH, previous)
                print("Completed job: " + previous, flush=True)
        except (ValueError, RuntimeError, OSError, urllib.error.URLError, KeyError) as err:
            print("Job not run/completed: " + str(err), flush=True)
        time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nWorker stopped.")
