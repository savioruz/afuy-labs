import { clean } from '../research/html.ts';
import type { WebProvider } from '../research/model.ts';
import { fetchPage, searchWeb } from '../research/service.ts';
import { parseMusicPlan, parsePlan, type MusicPlanRules, type PlanRules } from './dto.ts';
import {
  CHARACTER_POSES,
  MEDIUMS,
  TRANSITIONS,
  type AgentTool,
  type FilmPlan,
  type MusicPlan,
  type Problem,
  type Redraw
} from './model.ts';
import { problemList } from './prompt.ts';
import { readProjectFile, writeProjectFile } from './repository.ts';
import { sourceProblems } from './validator.ts';

/** What the planner may spend before it has to commit to a plan. */
const MAX_SEARCHES = 8;
const MAX_PAGES = 5;
/** How often finish is refused over minor problems before the file is accepted with them. */
const POLISH_REFUSALS = 2;

const string = (description: string) => ({ type: 'string', description });
const object = (properties: object, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const list = (items: object, description: string) => ({ type: 'array', items, description });

/** What the planner looked up, so a plan can be held against it. */
export interface Research {
  found: number;
  opened: number;
}

interface ResearchSetup {
  search: WebProvider | null;
  fetch: WebProvider | null;
  language: string;
  research: Research;
  log: (line: string) => void;
}

export function researchTools({ search, fetch, language, research, log }: ResearchSetup): AgentTool[] {
  let searches = 0;
  let pages = 0;
  // A provider that is down fails the same way on every call; saying it once is enough.
  const noticed = new Set<string>();
  const notice = (line: string) => {
    if (!noticed.has(line)) log(line);
    noticed.add(line);
  };
  return [
    {
      name: 'web_search',
      description: 'Search the web. Returns titles, URLs and snippets. Send several calls at once; they run in parallel.',
      parameters: object({ query: string('specific search words') }),
      readOnly: true,
      async run({ query }) {
        searches += 1;
        if (searches > MAX_SEARCHES)
          return { content: 'No searches left. Open the best pages you found with web_fetch, then submit the plan.' };
        const rows = await searchWeb({ query: String(query ?? ''), limit: 6, language, provider: search, notice });
        research.found += rows.length;
        return { content: rows.map((row) => `${row.title}\n${row.url}\n${row.snippet}`).join('\n\n') || 'No results. Try other words.' };
      }
    },
    {
      name: 'web_fetch',
      description: 'Read one public page as text. Use it to confirm a fact before the narrator says it.',
      parameters: object({ url: string('absolute http(s) URL') }),
      readOnly: true,
      async run({ url }) {
        pages += 1;
        if (pages > MAX_PAGES) return { content: 'No page reads left. Submit the plan; leave out anything you could not confirm.' };
        const page = await fetchPage(String(url ?? ''), fetch, notice);
        research.opened += 1;
        return { content: `${clean(page.title, 200)}\n${page.url}\n\n${page.text}` };
      }
    }
  ];
}

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    look: string(
      'art direction for every scene: ground, light, colour roles, type, texture; on illustration-only channels: 2D flat cel-shaded cartoon with dark ink #1C1B1A, no photographs'
    ),
    medium: {
      type: 'string',
      enum: MEDIUMS,
      description:
        'visual medium for the whole film: photo for real subjects and photographic styles; cartoon for flat 2D drawn styles; world for 2D characters in a lit 3D world'
    },
    transition: {
      type: 'string',
      enum: TRANSITIONS,
      description:
        'default transition between scenes: cut (default); dissolve; push (upwards); wipe; slide (sideways, for a story moving on); zoom (through the picture, for going deeper); iris (a closing circle, for cartoons)'
    },
    narration: list(object({ id: string('short id, e.g. l1'), text: string('the words the narrator speaks') }), 'spoken lines in order'),
    images: list(
      object({
        key: string('short id, e.g. hero'),
        source: {
          type: 'string',
          enum: ['search', 'generate', 'user'],
          description:
            'user for a photo the user supplied (given key, empty query and prompt); search for real subjects (photo medium only); generate for things no photo can show or backgrounds/objects in cartoon/world films. On illustration-only channels use only "generate"'
        },
        query: string(
          'image search words naming the exact subject, place or product; still required on illustration-only, cartoon and world films even though never searched'
        ),
        prompt: string(
          'prompt for the image generator: subject, setting, light, framing; vertical; no text/logos/watermarks. On illustration-only channels: 2D flat cel-shaded cartoon with thick dark ink outline #1C1B1A'
        ),
        shows: string('what the viewer should recognise'),
        people: {
          type: 'boolean',
          description: 'whether the picture shows people; must be false for generated pictures in cartoon and world films'
        }
      }),
      'pictures; images[0] opens a photo film, optional in cartoon and world films'
    ),
    scenes: list(
      object(
        {
          id: string('short id, e.g. eruption'),
          lines: list({ type: 'string' }, 'ids of the narration lines spoken in this scene'),
          beat: string('what the viewer understands after it'),
          picture: string('the one dominant picture, where it sits and how large it is'),
          motion: string('what moves and which words trigger it'),
          onScreen: list(
            { type: 'string' },
            'short texts drawn in the picture; may be empty; never repeat narration/captions (including figures) and never duplicate a label in a scene'
          ),
          images: list({ type: 'string' }, 'keys of the photos shown; may be empty'),
          transition: { type: 'string', enum: TRANSITIONS, description: 'how this scene comes in; omit to use the film transition' },
          characterExpression: string('character expression: idle, shocked, confused, smug, explaining, talking, or none when absent'),
          characterPose: { type: 'string', enum: CHARACTER_POSES, description: 'pose for a rig character; defaults to standing' }
        },
        ['id', 'lines', 'beat', 'picture', 'motion', 'onScreen', 'images']
      ),
      'scenes in order'
    ),
    sources: list(
      object({ url: string('page that confirms the fact'), title: string('its title'), claim: string('the fact') }),
      'one entry per fact taken from the web'
    ),
    changed: {
      type: 'object',
      properties: { art: { type: 'boolean' }, scenes: { type: 'array', items: { type: 'string' } } },
      description: 'revisions only: parts to draw again although their plan entry stays the same'
    }
  },
  required: ['look', 'medium', 'transition', 'narration', 'images', 'scenes', 'sources']
};

/** `research` is null for a revision, whose facts were checked when the film was first planned. */
export function submitPlanTool(
  durationS: number,
  research: Research | null,
  rules: PlanRules,
  accept: (plan: FilmPlan, redraw: Redraw) => void
): AgentTool {
  return {
    name: 'submit_plan',
    description:
      'Hand over the complete plan. Subagents start drawing at once. Problems come back as a list; fix all of them and submit again.',
    parameters: PLAN_SCHEMA,
    readOnly: false,
    async run(input) {
      const { plan, redraw, problems } = parsePlan(input, durationS, rules);
      // Only when the web answered: a film must still be possible while search is down.
      if (research?.found && !research.opened)
        problems.push(
          'research: no page was opened yet. Read the two or three best results with web_fetch and use their concrete facts and figures.'
        );
      if (research?.opened && !plan.sources.length) problems.push('sources: list the pages that confirm what the narrator says.');
      if (problems.length) return { content: `Not accepted:\n- ${problems.join('\n- ')}` };
      accept(plan, redraw);
      return { content: 'Accepted.', finished: true };
    }
  };
}

interface FileJob {
  projectDir: string;
  file: string;
  /** Draws the file in the renderer. */
  check: () => Promise<Problem[]>;
  onProblems: (problems: Problem[]) => void;
}

/**
 * write_file, edit_file and finish bound to one file. Every save is checked and the verdict is the
 * reply. Only the agent knows whether a clean save was its last step, so it ends the job itself.
 */
export function fileTools({ projectDir, file, check, onProblems }: FileJob): AgentTool[] {
  let refusals = 0;
  let last: Problem[] | null = null;
  const save = async (code: string) => {
    let problems = sourceProblems(code);
    // Keep broken source too: the agent edits it by its own line numbers.
    writeProjectFile(projectDir, file, code);
    if (!problems.length) problems = await check();
    last = problems;
    onProblems(problems);
    return {
      content: problems.length
        ? `Saved ${file}, then drawn in the renderer. Fix these, preferably with one edit_file call per place:\n${problemList(problems)}`
        : `Saved ${file} and drawn in the renderer: no problems found. Make the changes that are still missing, then call finish.`
    };
  };
  return [
    {
      name: 'edit_file',
      description: `Replace one exact passage of ${file}. Saves, draws and checks the result.`,
      parameters: object({ old_string: string('text that occurs exactly once'), new_string: string('its replacement') }),
      readOnly: false,
      async run({ old_string, new_string }) {
        const code = readProjectFile(projectDir, file);
        if (code === null) return { content: `${file} does not exist yet; use write_file.` };
        const before = String(old_string ?? '');
        const found = before ? code.split(before).length - 1 : 0;
        if (found !== 1) return { content: `old_string occurs ${found} times in ${file}; nothing was changed.` };
        return save(code.replace(before, () => String(new_string ?? '')));
      }
    },
    {
      name: 'write_file',
      description: `Write the whole of ${file}. Saves, draws and checks the result.`,
      parameters: object({ content: string('complete JavaScript source') }),
      readOnly: false,
      async run({ content }) {
        const code = String(content ?? '');
        return code.trim() ? save(code) : { content: 'content is empty; nothing was saved.' };
      }
    },
    {
      name: 'finish',
      description: `Declare ${file} complete: everything the assignment asks for is in it and every helper you added is used. May follow the last save in the same reply.`,
      parameters: object({}),
      readOnly: false,
      async run() {
        if (!last) return { content: 'Nothing was saved yet; use edit_file or write_file first.' };
        const fatal = last.some((problem) => problem.fatal);
        if (fatal || (last.length && refusals < POLISH_REFUSALS)) {
          refusals += 1;
          return { content: `Not finished. Fix these first:\n${problemList(last)}` };
        }
        return { content: 'Done.', finished: true };
      }
    }
  ];
}

const MUSIC_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    look: string(
      'art direction shared by every scene: ground, light, colour roles, type, texture, motion language; on illustration-only channels: 2D flat cel-shaded cartoon with dark ink #1C1B1A, no photographs'
    ),
    medium: {
      type: 'string',
      enum: MEDIUMS,
      description:
        'visual medium for the whole film: photo for real subjects and photographic styles; cartoon for flat 2D drawn styles; world for 2D characters in a lit 3D world'
    },
    transition: {
      type: 'string',
      enum: TRANSITIONS,
      description:
        'default transition between scenes: cut (default); dissolve; push (upwards); wipe; slide (sideways, for a story moving on); zoom (through the picture, for going deeper); iris (a closing circle, for cartoons)'
    },
    mood: string('the emotional direction of the film, one or two sentences'),
    images: list(
      object({
        key: string('short id, e.g. hero'),
        source: {
          type: 'string',
          enum: ['search', 'generate', 'user'],
          description:
            'user for a photo the user supplied (given key, empty query and prompt); search (photo medium only) or generate otherwise; on illustration-only channels use only "generate". May be empty: draw everything in code.'
        },
        query: string(
          'image search words naming the exact subject; still required on illustration-only, cartoon and world films even though never searched'
        ),
        prompt: string(
          'prompt for the image generator; no text/logos/watermarks. On illustration-only channels: 2D flat cel-shaded cartoon with thick dark ink outline #1C1B1A'
        ),
        shows: string('what the viewer should recognise'),
        people: {
          type: 'boolean',
          description: 'whether the picture shows people; must be false for generated pictures in cartoon and world films'
        }
      }),
      'optional pictures; empty when everything is drawn in code'
    ),
    scenes: list(
      object(
        {
          id: string('short id, e.g. open'),
          beats: { type: 'integer', minimum: 1, description: 'length of this scene in beats (or even units without tempo sync)' },
          beat: string('what the viewer sees and feels in this scene'),
          picture: string('the one dominant picture, where it sits and how large it is'),
          motion: string('what moves and how it lands on the beat'),
          onScreen: list({ type: 'string' }, '0 to 3 very short labels; may be empty; never repeat the same label in a scene'),
          images: list({ type: 'string' }, 'keys of the photos shown; may be empty'),
          transition: { type: 'string', enum: TRANSITIONS, description: 'how this scene comes in; omit to use the film transition' },
          characterExpression: string('character expression: idle, shocked, confused, smug, explaining, talking, or none when absent'),
          characterPose: { type: 'string', enum: CHARACTER_POSES, description: 'pose for a rig character; defaults to standing' }
        },
        ['id', 'beats', 'beat', 'picture', 'motion', 'onScreen', 'images']
      ),
      'scenes in order; beats must sum to the total'
    ),
    sources: list(
      object({ url: string('page that confirms the theme'), title: string('its title'), claim: string('what it says') }),
      'only when web research was used'
    ),
    changed: {
      type: 'object',
      properties: { art: { type: 'boolean' }, scenes: { type: 'array', items: { type: 'string' } } },
      description: 'revisions only: parts to draw again although their plan entry stays the same'
    }
  },
  required: ['look', 'medium', 'transition', 'mood', 'images', 'scenes']
};

/** Music shorts have no narration; their plan is checked against the beat total and photo rules. */
export function submitMusicPlanTool(
  units: number,
  research: Research | null,
  rules: Omit<MusicPlanRules, 'units'>,
  accept: (plan: MusicPlan, redraw: Redraw) => void
): AgentTool {
  return {
    name: 'submit_music_plan',
    description:
      'Hand over the complete music-short plan. Subagents start drawing at once. Problems come back as a list; fix all of them and submit again.',
    parameters: MUSIC_PLAN_SCHEMA,
    readOnly: false,
    async run(input) {
      const { plan, redraw, problems } = parseMusicPlan(input, { units, ...rules });
      if (research?.found && !research.opened)
        problems.push('research: no page was opened yet. Read the one or two best results with web_fetch before choosing the mood.');
      if (research?.opened && !plan.sources.length) problems.push('sources: list the pages that tell you what the song is about.');
      if (problems.length) return { content: `Not accepted:\n- ${problems.join('\n- ')}` };
      accept(plan, redraw);
      return { content: 'Accepted.', finished: true };
    }
  };
}
