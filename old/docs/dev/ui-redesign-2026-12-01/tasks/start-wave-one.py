"""Start one independent batch of Orca workers; never retry mutations."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess

cli = '/Applications/Orca.app/Contents/Resources/bin/orca'
root = Path(__file__).resolve().parent
receipt_dir = root / 'receipts'
receipt_dir.mkdir(exist_ok=True)

run = subprocess.run([
    cli, 'orchestration', 'run-create', '--environment', 'local',
    '--objective', 'Redesign all AIOS Lite UI professionally with real shared shadcn/ui; parallel foundation, shell, Dream, Care then remaining pages/modules; preserve current functionality and verify browser accessibility.',
    '--json',
], text=True, capture_output=True)
(receipt_dir / 'run.out.json').write_text(run.stdout)
(receipt_dir / 'run.err.txt').write_text(run.stderr)
print(json.dumps({'runExit': run.returncode, 'receipt': run.stdout, 'error': run.stderr}), flush=True)
if run.returncode:
    raise SystemExit(run.returncode)
result = json.loads(run.stdout)
payload = result.get('result', result)
run_id = payload.get('runId') or payload.get('id') or payload.get('run', {}).get('id')
if not run_id:
    raise SystemExit('Run receipt has no recognized id; inspect receipt before any worker start.')

specs = [
    ('01-foundation', 'AIOS shadcn foundation'),
    ('02-shell', 'AIOS application shell'),
    ('03-dream', 'AIOS Dream redesign'),
    ('04-care', 'AIOS Customer Care redesign'),
]

def start(item):
    name, title = item
    proc = subprocess.run([
        cli, 'orchestration', 'worker-start', '--environment', 'local',
        '--run', run_id, '--spec-file', str(root / (name + '.md')),
        '--task-title', title, '--worktree', 'current', '--agent', 'codex', '--json',
    ], text=True, capture_output=True)
    (receipt_dir / (name + '.out.json')).write_text(proc.stdout)
    (receipt_dir / (name + '.err.txt')).write_text(proc.stderr)
    print(json.dumps({'worker': name, 'exit': proc.returncode, 'receipt': proc.stdout, 'error': proc.stderr}), flush=True)

with ThreadPoolExecutor(max_workers=4) as executor:
    list(executor.map(start, specs))
