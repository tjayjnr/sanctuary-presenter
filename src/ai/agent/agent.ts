// The assistant's work loop, like an AI coding agent: send the request with the list of app tools,
// run each tool the model asks for (asking the operator first when needed), send the results back,
// and repeat until the model has finished. Works with Claude (Messages API) and OpenAI (Responses API).
import type { Library } from '../../types';
import { getLib, update } from '../../lib/store';
import { uid, today } from '../../lib/util';
import { itemTitle } from '../../control/itemSlides';
import { callAgentStep, type Provider, type AIPrefs } from '../client';
import { TOOLS, toolByName, type ToolContext, type ToolDef } from './tools';

export type StepStatus = 'running' | 'waiting' | 'done' | 'error' | 'denied';
export interface ToolStep {
  id: string;
  kind: 'tool';
  name: string;
  label: string;
  input: Record<string, unknown>;
  risk: ToolDef['risk'];
  status: StepStatus;
  summary?: string;
  error?: string;
}
export interface TextStep {
  id: string;
  kind: 'text';
  text: string;
}
export type Step = ToolStep | TextStep;

export interface Turn {
  id: string;
  user: string;
  steps: Step[];
  status: 'running' | 'done' | 'error' | 'stopped';
  error?: string;
  /** Library as it was before this turn's first change, for Undo. */
  undo?: Library;
  undone?: boolean;
}

export interface Conversation {
  provider: Provider;
  model: string;
  turns: Turn[];
  /** Claude: the full message history (assistant content echoed back unchanged). */
  claude: unknown[];
  /** OpenAI: id of the last response, so the server keeps the history. */
  openaiPrev?: string;
}

/** 'ask': every change waits for approval. 'auto': changes run straight away; going live and deleting still ask. */
export type Mode = 'ask' | 'auto';

export function newConversation(provider: Provider, model: string): Conversation {
  return { provider, model, turns: [], claude: [] };
}

export function systemPrompt(p: Pick<AIPrefs, 'churchName' | 'churchNotes'>) {
  return [
    `You are the assistant built into Sanctuary Presenter, the presentation software that runs worship services${p.churchName ? ` at ${p.churchName}` : ''}. You work like a capable colleague sitting at the media desk: the operator tells you what they need in plain words and you do it in the app with your tools.`,
    '',
    'How to work:',
    '- Look before you act: call get_overview (and search or read tools) to see the open service, songs and themes instead of guessing ids or positions.',
    '- Then do the whole job with tools: create songs, build and reorder the service, add scripture, make slides, design themes and fliers, change settings. Several independent tool calls can go in one step.',
    '- Service items are numbered from 1, as the operator sees them. Re-check with get_overview after changes if you need the new numbers.',
    '- If a request is unclear in a way that matters (which service, which song), ask one short question instead of guessing. For small choices, pick a sensible option and say what you chose.',
    '- When finished, reply in 1-3 short sentences saying what you did. No long explanations, no markdown headings.',
    '- going live and deleting always need the operator\'s approval; the app asks them for you. If they deny a step, do not try it another way.',
    '',
    'Content rules:',
    '- Scripture: never quote Bible text from memory. Add scripture items by reference (the app fills in the text) and use lookup_scripture or search_bible to read or find verses.',
    '- Songs: the library includes ~830 public-domain hymns; search it first. Only create songs from lyrics the operator pasted or that are clearly public domain. Never write out copyrighted song lyrics from memory; if asked to, say you can\'t and offer to format lyrics they paste or to import a CCLI SongSelect file.',
    '- Song lyrics format: [Verse 1] / [Chorus] / [Bridge] headings on their own lines, a blank line starts a new slide, 2-4 short lines per slide, no chords.',
    '- Slides: each slide is a few short lines that can be read from the back of the room.',
    '- Write for a Christian congregation: warm, clear, reverent and faithful to the Bible.',
    p.churchNotes ? `\nAbout this church: ${p.churchNotes}` : '',
    `\nToday is ${today()}.`,
  ].join('\n');
}

/** A short note about what the operator is looking at, sent with each request. */
function appContext(ctx: ToolContext) {
  const lib = getLib();
  const svc = lib.services.find((s) => s.id === lib.currentServiceId);
  const c = ctx.ctl();
  const parts = [`Open service: "${svc?.name}" (${svc?.date}, ${svc?.items.length ?? 0} items)`];
  if (c.selected) {
    const n = c.selected.inService ? (svc?.items.findIndex((x) => x.id === c.selected!.item.id) ?? -1) + 1 : 0;
    parts.push(`selected: "${itemTitle(c.selected.item, lib)}"${n > 0 ? ` (item ${n})` : ''}`);
  }
  if (c.live) parts.push(`live on screen: "${c.live.title}" slide ${c.live.index + 1}/${c.live.slides.length}`);
  return `[App state: ${parts.join('; ')}]`;
}

export interface RunOptions {
  ctx: ToolContext;
  prefs: AIPrefs;
  mode: Mode;
  /** Called whenever the turn changes, so the panel can re-render. */
  onUpdate(): void;
  /** Ask the operator to approve a step. */
  approve(step: ToolStep): Promise<boolean>;
  isStopped(): boolean;
}

const MAX_STEPS = 30;

function needsApproval(t: ToolDef, mode: Mode) {
  return t.risk === 'ask' || (t.risk === 'edit' && mode === 'ask');
}

/** Run one tool call: approval, undo snapshot, execution. Returns the text sent back to the model. */
async function runTool(turn: Turn, name: string, input: Record<string, unknown>, o: RunOptions): Promise<{ content: string; isError: boolean }> {
  const tool = toolByName(name);
  const step: ToolStep = {
    id: uid('st_'),
    kind: 'tool',
    name,
    input,
    risk: tool?.risk ?? 'read',
    label: tool ? safeLabel(tool, input) : name,
    status: 'running',
  };
  turn.steps.push(step);
  o.onUpdate();
  if (!tool) {
    step.status = 'error';
    step.error = 'Unknown tool';
    return { content: `Unknown tool ${name}.`, isError: true };
  }
  if (needsApproval(tool, o.mode)) {
    step.status = 'waiting';
    o.onUpdate();
    const ok = await o.approve(step);
    if (!ok) {
      step.status = 'denied';
      o.onUpdate();
      return { content: 'The operator declined this step. Do not retry it; ask what they would like instead.', isError: true };
    }
    step.status = 'running';
    o.onUpdate();
  }
  // The store replaces its state object on every change, so comparing references tells us
  // whether this tool changed the library (going live or a stage message don't).
  const before = getLib();
  const snapshot = tool.risk !== 'read' && !turn.undo ? structuredClone(before) : null;
  try {
    const r = await tool.run(input, o.ctx);
    if (snapshot && getLib() !== before) turn.undo = snapshot;
    step.status = 'done';
    step.summary = r.summary;
    o.onUpdate();
    return { content: typeof r.result === 'string' ? r.result : JSON.stringify(r.result), isError: false };
  } catch (e) {
    step.status = 'error';
    step.error = String((e as Error).message || e);
    o.onUpdate();
    return { content: `Error: ${step.error}`, isError: true };
  }
}

function safeLabel(t: ToolDef, input: Record<string, unknown>) {
  try {
    return t.label(input);
  } catch {
    return t.name;
  }
}

function addText(turn: Turn, text: string, o: RunOptions) {
  const t = text.trim();
  if (!t) return;
  turn.steps.push({ id: uid('st_'), kind: 'text', text: t });
  o.onUpdate();
}

// ---------- Claude ----------

type Block = { type: string; [k: string]: unknown };
interface ClaudeResponse {
  content: Block[];
  stop_reason: string;
}

/**
 * After a mid-answer fallback to another model, blocks before the last `fallback` block other than
 * text must not be echoed back (thinking and tool calls from the declined model).
 */
export function echoableContent(content: Block[]): Block[] {
  const last = content.map((b) => b.type).lastIndexOf('fallback');
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || b.type === 'text');
}

async function claudeTurn(conv: Conversation, turn: Turn, o: RunOptions) {
  const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));
  const system = systemPrompt(o.prefs);
  conv.claude.push({ role: 'user', content: [{ type: 'text', text: appContext(o.ctx) }, { type: 'text', text: turn.user }] });
  for (let i = 0; i < MAX_STEPS; i++) {
    if (o.isStopped()) return stop(turn, conv);
    const res = await callAgentStep<ClaudeResponse>('anthropic', {
      model: conv.model,
      max_tokens: 16000,
      system,
      tools,
      messages: conv.claude,
      output_config: { effort: 'medium' },
    });
    const content = echoableContent(res.content);
    conv.claude.push({ role: 'assistant', content });
    if (o.isStopped()) return stop(turn, conv);
    for (const b of content) if (b.type === 'text') addText(turn, String(b.text), o);
    if (res.stop_reason === 'refusal') throw new Error('Claude declined this request. Try rewording it.');
    const calls = content.filter((b) => b.type === 'tool_use');
    if (res.stop_reason !== 'tool_use' || !calls.length) {
      if (res.stop_reason === 'max_tokens') addText(turn, '(The answer was cut off because it was too long.)', o);
      return;
    }
    const results: Block[] = [];
    for (const c of calls) {
      if (o.isStopped()) {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: 'Stopped by the operator.', is_error: true });
        continue;
      }
      const r = await runTool(turn, String(c.name), (c.input as Record<string, unknown>) ?? {}, o);
      results.push({ type: 'tool_result', tool_use_id: c.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    conv.claude.push({ role: 'user', content: results });
  }
  addText(turn, 'I stopped after many steps. Tell me to continue if there is more to do.', o);
}

function stop(turn: Turn, conv: Conversation) {
  turn.status = 'stopped';
  // Close any open tool calls so the conversation can continue next time.
  const last = conv.claude[conv.claude.length - 1] as { role: string; content: Block[] } | undefined;
  if (last?.role === 'assistant') {
    const open = last.content.filter((b) => b.type === 'tool_use');
    if (open.length) conv.claude.push({ role: 'user', content: open.map((b) => ({ type: 'tool_result', tool_use_id: b.id, content: 'Stopped by the operator.', is_error: true })) });
  }
}

// ---------- OpenAI ----------

interface OpenAIItem {
  type: string;
  [k: string]: unknown;
}
interface OpenAIResponse {
  id: string;
  output: OpenAIItem[];
  status?: string;
}

async function openaiTurn(conv: Conversation, turn: Turn, o: RunOptions) {
  const tools = TOOLS.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema, strict: false }));
  const instructions = systemPrompt(o.prefs);
  let input: unknown[] = [{ role: 'user', content: `${appContext(o.ctx)}\n\n${turn.user}` }];
  for (let i = 0; i < MAX_STEPS; i++) {
    if (o.isStopped()) {
      turn.status = 'stopped';
      return;
    }
    const res = await callAgentStep<OpenAIResponse>('openai', {
      model: conv.model,
      instructions,
      input,
      tools,
      ...(conv.openaiPrev ? { previous_response_id: conv.openaiPrev } : {}),
    });
    conv.openaiPrev = res.id;
    for (const item of res.output) {
      if (item.type === 'message') {
        const parts = (item.content as { type: string; text?: string; refusal?: string }[]) ?? [];
        addText(turn, parts.map((p) => p.text ?? p.refusal ?? '').join(''), o);
      }
    }
    const calls = res.output.filter((x) => x.type === 'function_call');
    if (!calls.length) return;
    const outputs: unknown[] = [];
    for (const c of calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(String(c.arguments || '{}'));
      } catch {
        outputs.push({ type: 'function_call_output', call_id: c.call_id, output: 'Error: arguments were not valid JSON.' });
        continue;
      }
      if (o.isStopped()) {
        outputs.push({ type: 'function_call_output', call_id: c.call_id, output: 'Stopped by the operator.' });
        continue;
      }
      const r = await runTool(turn, String(c.name), args, o);
      outputs.push({ type: 'function_call_output', call_id: c.call_id, output: r.content });
    }
    input = outputs;
  }
  addText(turn, 'I stopped after many steps. Tell me to continue if there is more to do.', o);
}

// ---------- public ----------

export async function runTurn(conv: Conversation, text: string, o: RunOptions): Promise<Turn> {
  const turn: Turn = { id: uid('turn_'), user: text, steps: [], status: 'running' };
  conv.turns.push(turn);
  o.onUpdate();
  const historyStart = conv.claude.length;
  const prevResponse = conv.openaiPrev;
  try {
    if (conv.provider === 'openai') await openaiTurn(conv, turn, o);
    else await claudeTurn(conv, turn, o);
    if (turn.status === 'running') turn.status = 'done';
  } catch (e) {
    turn.status = 'error';
    turn.error = String((e as Error).message || e);
    // Forget the failed exchange so the next request starts from a valid history.
    // (Changes the tools already made stay in the app and can be undone.)
    conv.claude.length = historyStart;
    conv.openaiPrev = prevResponse;
  }
  o.onUpdate();
  return turn;
}

/** Put the library back as it was before this turn changed anything. */
export function undoTurn(turn: Turn) {
  if (!turn.undo || turn.undone) return;
  const snap = turn.undo;
  update((d) => {
    Object.assign(d, structuredClone(snap));
  });
  turn.undone = true;
}
