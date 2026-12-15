"""Run the complete baseline in a private PostgreSQL cluster; never uses .env."""
import os
import subprocess
import tempfile
from pathlib import Path


def main():
    candidates = [Path(os.environ["PGBIN"])] if "PGBIN" in os.environ else sorted(
        Path("/usr/lib/postgresql").glob("*/bin"), reverse=True
    )
    pg = next((p for p in candidates if (p / "initdb").is_file()), None)
    if pg is None:
        raise SystemExit("Install PostgreSQL server tools, or set PGBIN to their bin directory.")
    tests = Path(__file__).resolve().parent
    scratch = "/tmp/opencode" if Path("/tmp/opencode").is_dir() else None
    with tempfile.TemporaryDirectory(prefix="design-db-tests-", dir=scratch) as folder:
        work = Path(folder)
        data = work / "data"
        subprocess.run([pg / "initdb", "-D", data, "-A", "trust", "--no-locale", "--encoding=UTF8"],
                       check=True, capture_output=True)
        subprocess.run([pg / "pg_ctl", "-D", data, "-l", work / "server.log", "-o",
                        f"-k {work} -p 55441 -c listen_addresses=''", "-w", "start"],
                       check=True, capture_output=True)
        failed = False
        try:
            for test in sorted(tests.glob("*.integration.sql")):
                result = subprocess.run(
                    [pg / "psql", "-X", "-h", work, "-p", "55441", "-d", "postgres",
                     "-v", "ON_ERROR_STOP=1", "-q", "-f", test],
                    capture_output=True, text=True,
                )
                print(f'{"FAIL" if result.returncode else "PASS"} {test.name}')
                if result.returncode:
                    failed = True
                    print(result.stderr[-6000:])
        finally:
            subprocess.run([pg / "pg_ctl", "-D", data, "-m", "fast", "-w", "stop"],
                           check=True, capture_output=True)
        if failed:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
