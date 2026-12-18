import { AppError } from '../../shared/errors.ts';
import { CHARACTER_EXPRESSIONS, type CharacterExpression, type CharacterRenderType } from './model.ts';

export interface CharacterInput {
  name: string;
  description: string;
  visual_rules: string;
  render_type: CharacterRenderType;
  component_key: string | null;
  expressions: Partial<Record<CharacterExpression, string | File>>;
  reference_image: string | File | null;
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
  if (input.render_type !== 'code' && input.render_type !== 'sprite') throw new AppError('errors.character.component');
  if (!input.expressions || typeof input.expressions !== 'object' || Array.isArray(input.expressions)) throw new AppError('errors.character.expression');
  if (Object.keys(input.expressions).some((key) => !CHARACTER_EXPRESSIONS.includes(key as CharacterExpression))) throw new AppError('errors.character.expression');
  const component_key = typeof input.component_key === 'string' ? input.component_key.trim() : null;
  if (input.render_type === 'code' && component_key !== 'bang-jo') throw new AppError('errors.character.component');
  if (!input.expressions.idle) throw new AppError('errors.character.idle');
  for (const value of Object.values(input.expressions)) {
    if (typeof value !== 'string' && !(value instanceof File)) throw new AppError('errors.character.expression');
    if (input.render_type === 'code' && (typeof value !== 'string' || !value.trim() || value.length > 1000)) throw new AppError('errors.character.expression');
  }
  if (input.reference_image !== null && typeof input.reference_image !== 'string' && !(input.reference_image instanceof File)) throw new AppError('errors.character.imageFormat');
  return { ...input, name, description, visual_rules, component_key: input.render_type === 'code' ? component_key : null };
}
