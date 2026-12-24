import { AppError } from '../../shared/errors.ts';
import {
  CHARACTER_EXPRESSIONS,
  RIG_PART_NAMES,
  type CharacterExpression,
  type CharacterRenderType,
  type RigPart,
  type RigPartName
} from './model.ts';

export type RigInput = { parts: Partial<Record<RigPartName, Omit<RigPart, 'image'> & { image: string | File }>> };

export interface CharacterInput {
  name: string;
  description: string;
  visual_rules: string;
  render_type: CharacterRenderType;
  component_key: string | null;
  expressions: Partial<Record<CharacterExpression, string | File>>;
  reference_image: string | File | null;
  rig?: RigInput | null;
}

/** Validate the character bible independently of how a form supplies it. */
export function parseCharacter(input: CharacterInput): CharacterInput {
  if (!input || typeof input.name !== 'string') throw new AppError('errors.character.name');
  if (typeof input.description !== 'string' || typeof input.visual_rules !== 'string') throw new AppError('errors.character.details');
  const name = input.name.trim();
  const description = input.description.trim();
  const visual_rules = input.visual_rules.trim();
  if (!name || name.length > 120) throw new AppError('errors.character.name');
  if (description.length > 4000 || visual_rules.length > 12000) throw new AppError('errors.character.details');
  if (input.render_type !== 'code' && input.render_type !== 'sprite' && input.render_type !== 'rig')
    throw new AppError('errors.character.component');
  if (!input.expressions || typeof input.expressions !== 'object' || Array.isArray(input.expressions))
    throw new AppError('errors.character.expression');
  if (Object.keys(input.expressions).some((key) => !CHARACTER_EXPRESSIONS.includes(key as CharacterExpression)))
    throw new AppError('errors.character.expression');
  const component_key = typeof input.component_key === 'string' ? input.component_key.trim() : null;
  if (input.render_type === 'code' && component_key !== 'bang-jo') throw new AppError('errors.character.component');
  if (input.render_type !== 'rig' && !input.expressions.idle) throw new AppError('errors.character.idle');
  for (const value of Object.values(input.expressions)) {
    if (typeof value !== 'string' && !(value instanceof File)) throw new AppError('errors.character.expression');
    if (input.render_type !== 'sprite' && (typeof value !== 'string' || !value.trim() || value.length > 1000))
      throw new AppError('errors.character.expression');
  }
  if (input.render_type === 'rig') {
    const parts = input.rig?.parts;
    if (
      !parts ||
      typeof parts !== 'object' ||
      Array.isArray(parts) ||
      !parts.torso ||
      !parts.head ||
      Object.keys(parts).some((key) => !RIG_PART_NAMES.includes(key as RigPartName))
    )
      throw new AppError('errors.character.imageInvalid');
    for (const part of Object.values(parts)) {
      if (!part || (typeof part.image !== 'string' && !(part.image instanceof File))) throw new AppError('errors.character.imageInvalid');
      for (const key of ['x', 'y', 'width', 'height', 'pivotX', 'pivotY'] as const) {
        const value = part[key];
        if (
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < 0 ||
          value > 1 ||
          ((key === 'width' || key === 'height') && value === 0)
        )
          throw new AppError('errors.character.imageInvalid');
      }
    }
  }
  if (input.reference_image !== null && typeof input.reference_image !== 'string' && !(input.reference_image instanceof File))
    throw new AppError('errors.character.imageFormat');
  return { ...input, name, description, visual_rules, component_key: input.render_type === 'code' ? component_key : null };
}
