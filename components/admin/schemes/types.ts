export type EditorMarker = {
  key: string;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  crossCode: string;
};

export type EditorScheme = {
  id: number;
  imageUrl: string;
  categoryId: number | null;
  markers: EditorMarker[];
};

export type MarkerHandle = 'label' | 'point';
