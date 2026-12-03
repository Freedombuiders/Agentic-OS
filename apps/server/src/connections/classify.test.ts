import { describe, expect, it } from 'vitest';
import { actionClass, classifyTool, parsePaste, permAllows } from '@aios/shared';

describe('phân loại tool', () => {
  it('hành động trong tool cổng xét theo động từ', () => {
    expect(actionClass('GMAIL_FETCH_EMAILS')).toBe('read');
    expect(actionClass('GMAIL_SEND_EMAIL')).toBe('danger');
    expect(actionClass('GOOGLESHEETS_BATCH_UPDATE')).toBe('write');
    expect(actionClass('GOOGLE_DRIVE_LIST_FILES')).toBe('read');
    expect(actionClass('GITHUB_CREATE_AN_ISSUE')).toBe('write');
    expect(actionClass('SLACK_DELETE_MESSAGE')).toBe('danger');
    expect(actionClass('FOO_FROBNICATE')).toBe('danger');
  });
  it('tên tool và chú thích MCP', () => {
    expect(classifyTool('notion-search')).toBe('read');
    expect(classifyTool('notion-create-pages')).toBe('write');
    expect(classifyTool('send_message')).toBe('danger');
    expect(classifyTool('weird', { readOnlyHint: true })).toBe('read');
    expect(classifyTool('list_things', { destructiveHint: true })).toBe('danger');
    expect(classifyTool('execute', null, { read: ['execute'] })).toBe('read');
    expect(permAllows('readonly', 'write')).toBe(false);
    expect(permAllows('draft', 'write')).toBe(true);
    expect(permAllows('draft', 'danger')).toBe(false);
  });
  it('đọc cấu hình dán vào', () => {
    expect(parsePaste('https://mcp.context7.com/mcp')).toMatchObject({ transport: 'http', name: 'context7.com' });
    expect(parsePaste('{"mcpServers":{"pw":{"command":"npx","args":["-y","@playwright/mcp@latest"]}}}')).toMatchObject({ transport: 'stdio', command: 'npx', name: 'pw' });
    expect(parsePaste('claude mcp add --transport http linear https://mcp.linear.app/mcp --header "Authorization: Bearer abc"'))
      .toMatchObject({ name: 'linear', url: 'https://mcp.linear.app/mcp', headers: { Authorization: 'Bearer abc' } });
    expect(parsePaste('API_KEY=x npx -y firecrawl-mcp')).toMatchObject({ command: 'npx', env: { API_KEY: 'x' }, name: 'firecrawl' });
    expect(parsePaste('https://connect.composio.dev/mcp\nx-consumer-api-key: ck_1')).toMatchObject({ name: 'composio.dev', headers: { 'x-consumer-api-key': 'ck_1' } });
    expect(parsePaste('xin chào')).toBeNull();
  });
});
