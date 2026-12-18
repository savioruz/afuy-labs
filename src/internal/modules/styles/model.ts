export interface Style {
  id: number;
  slug: string;
  name: string;
  name_cn: string | null;
  category: string | null;
  film: string | null;
  line: string | null;
  uses: string;
  needs: string;
  requires_image_gen: number;
  source_url: string | null;
  license: string | null;
  attribution: string | null;
  synced_at: string;
  origin: 'bundled' | 'custom';
  source_style_id: number | null;
  example_key: string | null;
}

export interface StyleListItem extends Style {
  active_version_no: number | null;
  version_count: number;
}

/** A style that can be picked for a new video. */
export interface StyleOption {
  id: number;
  slug: string;
  name: string;
  name_cn: string | null;
  category: string | null;
  requires_image_gen: number;
  version_no: number;
}

export interface StyleVersion {
  id: number;
  style_id: number;
  version_no: number;
  content_ref: string;
  content_hash: string;
  change_note: string;
  source_version_id: number | null;
  is_active: number;
  created_at: string;
  source_version_no: number | null;
}

export interface LibraryInfo {
  path: string;
  exists: boolean;
  commit: string | null;
}

export interface DiffLine {
  type: 'same' | 'add' | 'del';
  text: string;
}
