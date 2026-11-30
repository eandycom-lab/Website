import json
import pathlib
import subprocess
import sys

payload_path = pathlib.Path("/tmp/payload.json")
if not payload_path.exists():
    print("Fehler: /tmp/payload.json nicht gefunden.")
    sys.exit(1)

data = json.loads(payload_path.read_text(encoding="utf-8"))
repo_root = pathlib.Path(data.get("repo_root", "/home/eandy/sysai-website")).expanduser()

for item in data.get("files", []):
    target = (repo_root / item["path"]).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(item["content"], encoding="utf-8")
    print(f"Geschrieben: {target}")

if data.get("run_build", True):
    subprocess.run(["npm", "run", "build"], cwd=repo_root, check=True)
    print("Build erfolgreich.")

if data.get("run_push", False):
    push_script = repo_root / "push.sh"
    subprocess.run(["bash", str(push_script)], cwd=repo_root, check=True)
    print("Push abgeschlossen.")
