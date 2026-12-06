import { describe, expect, it } from 'vitest';
import { echoableContent } from './agent';
import { TOOLS } from './tools';

describe('agent', () => {
  it('drops declined-model thinking and tool calls before a fallback block', () => {
    const content = [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: 'Partial' },
      { type: 'tool_use', id: 'a' },
      { type: 'fallback', from: {}, to: {} },
      { type: 'thinking', thinking: '' },
      { type: 'tool_use', id: 'b' },
    ];
    expect(echoableContent(content).map((b) => b.type)).toEqual(['text', 'fallback', 'thinking', 'tool_use']);
    const plain = [{ type: 'text' }, { type: 'tool_use' }];
    expect(echoableContent(plain)).toBe(plain);
  });

  it('defines valid, uniquely named tools', () => {
    const names = TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of TOOLS) {
      expect(t.name).toMatch(/^[a-z_]{3,64}$/);
      expect(t.schema.type).toBe('object');
      expect(t.description.length).toBeGreaterThan(20);
      for (const r of (t.schema.required as string[] | undefined) ?? []) expect(Object.keys(t.schema.properties as object)).toContain(r);
    }
    expect(TOOLS.filter((t) => t.risk === 'ask').map((t) => t.name).sort()).toEqual(['delete_song', 'go_live', 'remove_service_items']);
  });
});
