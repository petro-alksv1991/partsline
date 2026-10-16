import type { SchemeCrossCodeOption } from '@/actions/admin/scheme.action';

export type EditorMarker = {
  key: string;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  crossCodes: SchemeCrossCodeOption[];
};

export type EditorScheme = {
  id: number;
  imageUrl: string;
  markers: EditorMarker[];
};

export type MarkerHandle = 'label' | 'point';
