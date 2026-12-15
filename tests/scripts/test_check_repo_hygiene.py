import os
import shutil
import subprocess
import sys
from pathlib import Path


def test_staged_denylist_reads_index(tmp_path):
    script = Path("scripts/ci/check_repo_hygiene.py")
    (tmp_path / script.parent).mkdir(parents=True)
    shutil.copyfile(Path(__file__).resolve().parents[2] / script, tmp_path / script)
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env.update(
        GIT_CONFIG_GLOBAL=os.devnull,
        GIT_CONFIG_NOSYSTEM="1",
        SAIL_DENYLIST="synthetic_forbidden",
        SAIL_DENYLIST_FILE=".denylist",
    )

    def git(*args):
        subprocess.run(["git", *args], cwd=tmp_path, env=env, check=True)

    def check():
        return subprocess.run(
            [sys.executable, script, "--staged"],
            cwd=tmp_path,
            env=env,
            capture_output=True,
            text=True,
        )

    git("init", "-q")
    (tmp_path / "VERSION").write_text("1.0.0\n")
    config = tmp_path / "config.ini"
    config.write_text("label=initial\n")
    git("add", "VERSION", "config.ini")
    git(
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-qm",
        "Initial config",
    )

    config.write_text("label=clean\n")
    git("add", "config.ini")
    config.write_text("label=synthetic_forbidden\n")
    result = check()
    assert result.returncode == 0, result.stderr

    git("add", "config.ini")
    config.write_text("label=clean\n")
    result = check()
    assert result.returncode == 1
    assert "config.ini:1: matches private denylist" in result.stderr


def test_synthetic_fixture_types(monkeypatch, capsys):
    from scripts.ci import check_repo_hygiene as gate

    monkeypatch.setattr(gate, "load_denylist", lambda: [])
    for name in (".env", ".env.local", ".denylist", "a.pem", "a.key", "old_id_rsa", "a.tar.gz", "a.zip", "a.tgz"):
        path = f"tests/fixtures/synthetic/{name}"
        monkeypatch.setattr(gate, "git_files", lambda staged: [path])
        assert gate.main() == 1
        assert f"{path}: forbidden file type" in capsys.readouterr().err


def test_synthetic_csv(monkeypatch):
    from scripts.ci import check_repo_hygiene as gate

    monkeypatch.setattr(gate, "load_denylist", lambda: [])
    monkeypatch.setattr(gate, "git_files", lambda staged: ["fixtures/synthetic/data.csv"])
    assert gate.main() == 0


def test_content_skips(monkeypatch, tmp_path, capsys):
    import re

    from scripts.ci import check_repo_hygiene as gate

    monkeypatch.setattr(gate, "ROOT", tmp_path)
    (tmp_path / "VERSION").write_text("1")
    (tmp_path / "binary").write_bytes(b"\0")
    (tmp_path / "large").write_bytes(b"x" * (gate.TEXT_LIMIT + 1))
    monkeypatch.setattr(gate, "load_denylist", lambda: [re.compile("forbidden")])
    monkeypatch.setattr(gate, "git_files", lambda staged: ["VERSION", "binary", "large", "missing"])
    assert gate.main() == 0
    assert "3 skipped" in capsys.readouterr().out
