// Đăng ký MCP "flow" (node vendor/flow-mcp/dist/index.js) vào GenBot: bot gọi flow_generate, flow_wait, flow_assemble…
// Phiên MCP của bot là "client": nó chuyển việc sang tiến trình chủ do AIOS bật (engine.ts), cùng cổng/nhà/thư mục kết quả.
import path from 'node:path';
import type { ServerContext } from '../context.js';
import { registerStdioMcp, type McpRegisterDeps, type McpRegisterState, type StdioMcpEntry } from '../genbot/mcp-register.js';
import { flowDist, flowEnv, flowInstalled } from './engine.js';

export const FLOW_MCP_NAME = 'flow';

let last: McpRegisterState = { registered: false, enabled: null, error: null };
export const flowMcpStatus = (): McpRegisterState => ({ ...last });
export function resetFlowMcp(): void {
  last = { registered: false, enabled: null, error: null };
}

export function flowMcpEntry(): StdioMcpEntry {
  return { type: 'stdio', command: process.execPath, args: [path.join(flowDist(), 'index.js')], env: flowEnv() };
}

export async function ensureFlowMcp(ctx: ServerContext, deps: McpRegisterDeps = {}): Promise<McpRegisterState> {
  last = flowInstalled()
    ? await registerStdioMcp(ctx, FLOW_MCP_NAME, flowMcpEntry(), deps)
    : { registered: false, enabled: null, error: 'Chưa build Flow MCP. Chạy npm run flow:setup tại thư mục gốc của dự án.' };
  return last;
}
