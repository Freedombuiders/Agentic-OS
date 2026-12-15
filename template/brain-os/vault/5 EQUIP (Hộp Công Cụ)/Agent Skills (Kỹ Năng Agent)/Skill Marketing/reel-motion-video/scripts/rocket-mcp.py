# Gọi thẳng MCP rocketconnector (HTTP JSON-RPC) bằng header trong cấu hình Claude Code — không in khoá.
# Dùng khi phiên Claude Code chưa thấy tool mới của server (danh sách tool chỉ nạp lúc mở phiên).
#   rocket-mcp.py list                    → tên + mô tả các tool
#   rocket-mcp.py schema <tool>           → inputSchema của một tool
#   rocket-mcp.py call <tool> '<json>'    → gọi tool (cẩn thận: tool ghi/đăng thì hỏi Hoàng trước)
#   rocket-mcp.py upload <file> <mime>    → prepare_media_upload → PUT → finalize_media_upload, in fileId
#                                           (giới hạn 25 MB = 26 214 400 byte; URL ký sẵn không in ra)
import json, os, sys, urllib.request, urllib.error
cfg_dir = os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~')
cfg = None
for p in [os.path.join(cfg_dir, '.claude.json'), os.path.expanduser('~/.claude.json')]:
    if os.path.exists(p):
        d = json.load(open(p))
        s = (d.get('mcpServers') or {}).get('rocketconnector')
        if s: cfg = s; break
if not cfg: sys.exit('không thấy cấu hình rocketconnector')
URL = cfg['url']; HDR = dict(cfg.get('headers') or {})
sid = None
def rpc(method, params=None, notify=False):
    global sid
    body = {'jsonrpc': '2.0', 'method': method}
    if params is not None: body['params'] = params
    if not notify: body['id'] = 1
    h = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'User-Agent': 'claude-code-rc/0.1', **HDR}
    if sid: h['Mcp-Session-Id'] = sid
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), headers=h, method='POST')
    try:
        r = urllib.request.urlopen(req, timeout=300)
    except urllib.error.HTTPError as e:
        sys.exit(f'HTTP {e.code} ở {method}: ' + e.read().decode(errors='ignore')[:400])
    sid = r.headers.get('Mcp-Session-Id') or sid
    raw = r.read().decode()
    if notify or not raw.strip(): return None
    if raw.lstrip().startswith('{'): return json.loads(raw)
    for line in raw.splitlines():
        if line.startswith('data:'):
            m = json.loads(line[5:].strip())
            if 'result' in m or 'error' in m: return m
    return None
init = rpc('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'rocket-mcp', 'version': '0.1'}})
rpc('notifications/initialized', notify=True)
cmd = sys.argv[1]
if cmd in ('list', 'schema'):
    tools = rpc('tools/list', {})['result']['tools']
    if cmd == 'list':
        print(len(tools), 'tool')
        for t in tools: print('-', t['name'], '·', (t.get('description') or '')[:150].replace('\n', ' '))
    else:
        t = next(t for t in tools if t['name'] == sys.argv[2]); print(t.get('description')); print(json.dumps(t['inputSchema'], ensure_ascii=False, indent=1))
elif cmd == 'call':
    r = rpc('tools/call', {'name': sys.argv[2], 'arguments': json.loads(sys.argv[3] if len(sys.argv) > 3 else '{}')})
    print(json.dumps(r.get('result', r), ensure_ascii=False, indent=1)[:6000])
elif cmd == 'upload':
    # prepare → PUT (curl, header giữ nguyên) → finalize; không in URL ký sẵn
    import subprocess
    f = sys.argv[2]; mime = sys.argv[3]; size = os.path.getsize(f)
    r = rpc('tools/call', {'name': 'prepare_media_upload', 'arguments': {'fileName': os.path.basename(f), 'mimeType': mime, 'size': size}})['result']
    data = r.get('structuredContent') or json.loads(r['content'][0]['text'])
    fid = data['fileId']; print('fileId', fid, '· hết hạn', data.get('expiresAt'), '· method', data.get('method'))
    args = ['curl', '-sS', '-o', '/dev/null', '-w', '%{http_code}', '-X', data.get('method', 'PUT'), '--data-binary', '@' + f]
    for k, v in (data.get('headers') or {}).items(): args += ['-H', f'{k}: {v}']
    code = subprocess.run(args + [data['uploadUrl']], capture_output=True, text=True)
    print('PUT http', code.stdout.strip(), code.stderr.strip()[:200])
    fin = rpc('tools/call', {'name': 'finalize_media_upload', 'arguments': {'fileId': str(fid)}})
    print(json.dumps(fin.get('result', fin), ensure_ascii=False)[:800])
