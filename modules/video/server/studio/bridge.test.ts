// RocketFlow lives in a separate, optional install: without it the bridge stays off quietly.
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RocketFlowBridge, RocketFlowUnavailableError } from './bridge.js';

describe('RocketFlowBridge without RocketFlow installed', () => {
  const missing = path.join(os.tmpdir(), 'aios-no-rocketflow', 'mcp-server', 'index.mjs');

  it('reports unavailable and refuses calls without spawning anything', async () => {
    const bridge = new RocketFlowBridge(missing);
    expect(bridge.available()).toBe(false);
    await expect(bridge.call('rocketflow_status', {})).rejects.toBeInstanceOf(RocketFlowUnavailableError);
    await expect(bridge.call('rocketflow_status', {})).rejects.toThrow(/ROCKETFLOW_MCP_SERVER/);
    await bridge.close();
  });
});
