export const CHARACTER_EXPRESSIONS = ['idle', 'shocked', 'confused', 'smug', 'explaining', 'talking'] as const;
export type CharacterExpression = (typeof CHARACTER_EXPRESSIONS)[number];
export type CharacterExpressions = Partial<Record<CharacterExpression, string>>;
export type CharacterRenderType = 'code' | 'sprite' | 'rig';

export const RIG_PART_NAMES = [
  'torso',
  'head',
  'upperArmLeft',
  'lowerArmLeft',
  'upperArmRight',
  'lowerArmRight',
  'upperLegLeft',
  'lowerLegLeft',
  'upperLegRight',
  'lowerLegRight'
] as const;
export type RigPartName = (typeof RIG_PART_NAMES)[number];
export interface RigPart {
  image: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
}
export interface Rig {
  parts: Partial<Record<RigPartName, RigPart>>;
}

export interface CharacterVersion {
  id: number;
  character_id: number;
  version_no: number;
  name: string;
  description: string;
  visual_rules: string;
  expressions: CharacterExpressions;
  reference_image: string | null;
  palette: string[];
  component_key: string | null;
  render_type: CharacterRenderType;
  rig: Rig | null;
  created_at: string;
}

export interface Character {
  id: number;
  name: string;
  description: string;
  visual_rules: string;
  expressions: CharacterExpressions;
  reference_image: string | null;
  palette: string[];
  component_key: string | null;
  render_type: CharacterRenderType;
  rig: Rig | null;
  version_id: number;
  version_no: number;
  created_at: string;
  updated_at: string;
}
