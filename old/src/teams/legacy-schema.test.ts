// The old package schema name still installs, with a warning; new exports always write aios-team/v1.
import { describe, expect, it } from 'vitest';
import { buildTeamManifest } from './package.js';
import { TEAM_SCHEMA } from './types.js';

const files = (schema: string) =>
  new Map<string, Buffer>([
    ['TEAM.md', Buffer.from(`---\nschema: ${schema}\nname: X\nslug: x\ndescription: d\nmanager: a1\n---\n`)],
    ['agents/a1/agent.yaml.template', Buffer.from('name: A\nruntime: genbot\n')],
    ['agents/a1/persona.md', Buffer.from('p')],
  ]);

describe('team package schema names', () => {
  it('accepts claudeclaw-team/v1 with a deprecation warning', () => {
    const r = buildTeamManifest(files('claudeclaw-team/v1'));
    expect(r.errors).toEqual([]);
    expect(r.manifest).not.toBeNull();
    expect(r.warnings.join(' ')).toMatch(/tên cũ/);
  });

  it('aios-team/v1 gives no schema warning; unknown names are refused', () => {
    expect(TEAM_SCHEMA).toBe('aios-team/v1');
    expect(buildTeamManifest(files('aios-team/v1')).warnings.join(' ')).not.toMatch(/tên cũ/);
    expect(buildTeamManifest(files('other/v9')).errors.join(' ')).toMatch(/schema phải là aios-team\/v1/);
  });
});
