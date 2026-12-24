import { error, fail, isRedirect, json, redirect, type Actions, type RequestHandler, type ServerLoad } from '@sveltejs/kit';
import type { CharacterInput } from '../modules/characters/dto.ts';
import { CHARACTER_EXPRESSIONS, RIG_PART_NAMES, type CharacterExpression } from '../modules/characters/model.ts';
import {
  createCharacter,
  deleteCharacter,
  findCharacter,
  generateReference,
  listCharacters,
  updateCharacter
} from '../modules/characters/service.ts';
import { requireProviderFor } from '../modules/providers/service.ts';
import { AppError, messageOf } from '../shared/errors.ts';
import { t } from '../shared/i18n.ts';

export const list: ServerLoad = () => ({ characters: listCharacters() });

export const detail: ServerLoad = ({ params }) => {
  if (params.id === 'new') return { character: null };
  const character = findCharacter(Number(params.id));
  if (!character) error(404, t('characters.notFound'));
  return { character };
};

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const upload = (form: FormData, name: string): File | null => {
  const value = form.get(name);
  return value instanceof File && value.size ? value : null;
};

export const actions: Actions = {
  save: async ({ params, request }) => {
    const form = await request.formData();
    const existing = params.id === 'new' ? null : findCharacter(Number(params.id));
    if (params.id !== 'new' && !existing) error(404, t('characters.notFound'));
    const renderType = text(form, 'render_type');
    const values = {
      name: text(form, 'name'),
      description: text(form, 'description'),
      visual_rules: text(form, 'visual_rules'),
      render_type: renderType,
      component_key: text(form, 'component_key'),
      expressions: Object.fromEntries(CHARACTER_EXPRESSIONS.map((key) => [key, text(form, `expression_${key}`)])),
      rig: Object.fromEntries(
        RIG_PART_NAMES.map((part) => [
          part,
          Object.fromEntries(['x', 'y', 'width', 'height', 'pivotX', 'pivotY'].map((field) => [field, text(form, `rig_${part}_${field}`)]))
        ])
      )
    };
    try {
      if (renderType !== 'code' && renderType !== 'sprite' && renderType !== 'rig') throw new AppError('errors.generic');
      if (renderType === 'code' && values.component_key !== 'bang-jo') throw new AppError('errors.generic');
      const expressions: CharacterInput['expressions'] = {};
      for (const key of CHARACTER_EXPRESSIONS) {
        const value =
          renderType === 'sprite'
            ? (upload(form, `sprite_${key}`) ??
              (existing?.render_type === 'sprite' && !form.has(`remove_${key}`) ? existing.expressions[key] : undefined))
            : values.expressions[key as CharacterExpression];
        if (value) expressions[key] = value;
      }
      const rig: CharacterInput['rig'] = renderType === 'rig' ? { parts: {} } : null;
      if (rig) {
        for (const part of RIG_PART_NAMES) {
          const image =
            upload(form, `rig_${part}`) ??
            (existing?.render_type === 'rig' && !form.has(`remove_rig_${part}`) ? existing.rig?.parts[part]?.image : undefined);
          if (!image) continue;
          const fields = values.rig[part];
          rig.parts[part] = {
            image,
            x: fields.x === '' ? NaN : Number(fields.x),
            y: fields.y === '' ? NaN : Number(fields.y),
            width: fields.width === '' ? NaN : Number(fields.width),
            height: fields.height === '' ? NaN : Number(fields.height),
            pivotX: fields.pivotX === '' ? NaN : Number(fields.pivotX),
            pivotY: fields.pivotY === '' ? NaN : Number(fields.pivotY)
          };
        }
      }
      const reference_image = upload(form, 'reference_image') ?? (!form.has('remove_reference') ? existing?.reference_image : null) ?? null;
      const input: CharacterInput = {
        ...values,
        render_type: renderType,
        component_key: renderType === 'code' ? values.component_key : null,
        expressions,
        reference_image,
        rig
      };
      const character = existing ? await updateCharacter(existing.id, input) : await createCharacter(input);
      redirect(303, `/characters/${character.id}`);
    } catch (err) {
      if (isRedirect(err)) throw err;
      return fail(400, { error: messageOf(err), values });
    }
  },
  delete: async ({ params }) => {
    const character = findCharacter(Number(params.id));
    if (!character) error(404, t('characters.notFound'));
    try {
      await deleteCharacter(character.id);
    } catch (err) {
      return fail(400, { error: messageOf(err) });
    }
    redirect(303, '/characters');
  }
};

export const generate: RequestHandler = async ({ request }) => {
  try {
    const form = await request.formData();
    const name = text(form, 'name');
    if (!name) throw new AppError('errors.generic');
    const description = text(form, 'description');
    const rules = text(form, 'visual_rules');
    const guidance = text(form, 'prompt');
    const prompt = [
      `Create a character reference image for ${name}.`,
      description && `Character description: ${description}`,
      rules && `Visual rules: ${rules}`,
      guidance && `Additional guidance: ${guidance}`
    ]
      .filter(Boolean)
      .join('\n');
    const file = await generateReference(requireProviderFor('image_gen'), prompt);
    return new Response(await file.arrayBuffer(), { headers: { 'content-type': file.type, 'cache-control': 'no-store' } });
  } catch (err) {
    return json({ error: messageOf(err) }, { status: 400 });
  }
};
