import { describe, expect, it } from 'vitest';
import {
  fnv1a,
  generateCharacterAppearance,
  generateProjectTheme,
} from '../client/simulation/seed.ts';

describe('seed — deterministic project themes & character appearances', () => {
  it('produces identical project themes for the same projectId', () => {
    const a = generateProjectTheme('D:\\Projects\\agent-studio');
    const b = generateProjectTheme('D:\\Projects\\agent-studio');
    const c = generateProjectTheme('d:\\projects\\agent-studio');

    expect(a).toEqual(b);
    expect({ ...a, projectId: '' }).toEqual({ ...c, projectId: '' });
    expect(a.desks).toHaveLength(6);
    expect(a.catStartIndex).not.toBe(a.dogStartIndex);
    expect(a.wallArt[0]).not.toBe(a.wallArt[1]);
  });

  it('produces varied decor across distinct projectIds', () => {
    const projects = [
      'D:\\Projects\\alpha',
      'D:\\Projects\\beta',
      'D:\\Projects\\gamma',
      'D:\\Projects\\delta',
      'D:\\Projects\\epsilon',
      'D:\\Projects\\zeta',
      'D:\\Projects\\eta',
      'D:\\Projects\\theta',
    ];

    const themes = projects.map((p) => generateProjectTheme(p));
    const uniquePalettes = new Set(themes.map((t) => t.palette.name));
    const uniqueLavaLamps = new Set(themes.map((t) => t.lavaLamp.name));
    const uniqueSeeds = new Set(themes.map((t) => t.seed));

    expect(uniqueSeeds.size).toBe(projects.length);
    expect(uniquePalettes.size).toBeGreaterThanOrEqual(3);
    expect(uniqueLavaLamps.size).toBeGreaterThanOrEqual(3);
  });

  it('assigns distinct provider identities and deterministic character looks', () => {
    const codexA = generateCharacterAppearance('sess-42', 'codex');
    const codexB = generateCharacterAppearance('sess-42', 'codex');
    const agy = generateCharacterAppearance('sess-42', 'antigravity');

    expect(codexA).toEqual(codexB);
    expect(codexA.badgeLabel).toBe('CX');
    expect(agy.badgeLabel).toBe('AG');
    expect(codexA.nameplateGlow).not.toBe(agy.nameplateGlow);
    expect(codexA.hoodieColor).not.toBe(agy.hoodieColor);
    expect(fnv1a('a')).not.toBe(fnv1a('b'));
  });
});
