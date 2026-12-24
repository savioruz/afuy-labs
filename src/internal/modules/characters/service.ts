import { AppError } from '../../shared/errors.ts';
import type { LlmEndpoint } from '../llm/model.ts';
import { generateImage } from '../images/repository.ts';
import { parseCharacter, type CharacterInput } from './dto.ts';
import type { Character, CharacterExpression, CharacterExpressions, Rig, RigPartName } from './model.ts';
import {
  createCharacter as insertCharacter,
  updateCharacter as insertCharacterVersion,
  findCharacter,
  discardCharacterAsset,
  extractCharacterPalette,
  imageExtension,
  storeCharacterAsset,
  type VersionContent
} from './repository.ts';

export {
  listCharacters,
  findCharacter,
  listCharacterVersions,
  findCharacterVersion,
  deleteCharacter,
  setChannelCharacter
} from './repository.ts';

async function save(input: CharacterInput, current?: Character): Promise<Character> {
  const parsed = parseCharacter(input);
  const created: string[] = [];
  const store = async (value: string | File, allowed: Set<string>, sprite: boolean, pngOnly = false): Promise<string> => {
    if (typeof value === 'string') {
      if (!allowed.has(value)) throw new AppError(sprite ? 'errors.character.expression' : 'errors.character.imageInvalid');
      return value;
    }
    if (value.size === 0) throw new AppError('errors.character.imageInvalid');
    if (value.size > 10 * 1024 * 1024) throw new AppError('errors.character.imageSize');
    const bytes = Buffer.from(await value.arrayBuffer());
    if (pngOnly && imageExtension(bytes) !== 'png') throw new AppError('errors.character.imageFormat');
    const ref = storeCharacterAsset(bytes, sprite);
    created.push(ref);
    return ref;
  };
  try {
    const existingReference = new Set(current?.reference_image ? [current.reference_image] : []);
    const existingSprites = new Set(
      current?.render_type === 'sprite'
        ? Object.values(current.expressions).filter((value): value is string => typeof value === 'string')
        : []
    );
    const reference_image = parsed.reference_image === null ? null : await store(parsed.reference_image, existingReference, false);
    const palette = !reference_image
      ? []
      : reference_image === current?.reference_image
        ? current.palette
        : extractCharacterPalette(reference_image);
    const expressions: CharacterExpressions = {};
    for (const [key, value] of Object.entries(parsed.expressions)) {
      if (value === undefined) continue;
      expressions[key as CharacterExpression] =
        parsed.render_type === 'sprite' ? await store(value, existingSprites, true) : (value as string).trim();
    }
    let rig: Rig | null = null;
    if (parsed.render_type === 'rig' && parsed.rig) {
      rig = { parts: {} };
      for (const [key, part] of Object.entries(parsed.rig.parts)) {
        if (!part) continue;
        const partName = key as RigPartName;
        const existingImage = current?.render_type === 'rig' ? current.rig?.parts[partName]?.image : undefined;
        rig.parts[partName] = { ...part, image: await store(part.image, new Set(existingImage ? [existingImage] : []), true, true) };
      }
    }
    const content: VersionContent = {
      name: parsed.name,
      description: parsed.description,
      visual_rules: parsed.visual_rules,
      render_type: parsed.render_type,
      component_key: parsed.component_key,
      reference_image,
      palette,
      expressions,
      rig
    };
    return current ? insertCharacterVersion(current.id, content) : insertCharacter(content);
  } catch (error) {
    for (const ref of created) discardCharacterAsset(ref);
    throw error;
  }
}

export async function createCharacter(input: CharacterInput): Promise<Character> {
  return save(input);
}

export async function updateCharacter(id: number, input: CharacterInput): Promise<Character> {
  const current = findCharacter(id);
  if (!current) throw new AppError('errors.character.notFound');
  return save(input, current);
}

/** Generate only a reference image; providers need not accept image input or support alpha. */
export async function generateReference(endpoint: LlmEndpoint, prompt: string): Promise<File> {
  if (!prompt.trim()) throw new AppError('errors.character.prompt');
  const bytes = await generateImage(endpoint, prompt.trim());
  const ext = imageExtension(bytes);
  if (!ext) throw new AppError('errors.character.imageFormat');
  if (bytes.length > 10 * 1024 * 1024) throw new AppError('errors.character.imageSize');
  return new File([new Uint8Array(bytes)], `reference.${ext}`, { type: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
}
