export const CHARACTER_EXPRESSIONS = ['idle', 'shocked', 'confused', 'smug', 'explaining', 'talking'] as const;
export type CharacterExpression = (typeof CHARACTER_EXPRESSIONS)[number];
export type CharacterExpressions = Partial<Record<CharacterExpression, string>>;
export type CharacterRenderType = 'code' | 'sprite';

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
  version_id: number;
  version_no: number;
  created_at: string;
  updated_at: string;
}
