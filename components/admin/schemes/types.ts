export type EditorMarker = {
  key: string;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  crossCodes: string[];
};

export function markerHasCrossCode(codes: string[]) {
  return codes.some((code) => code.trim() !== '');
}

export type EditorScheme = {
  id: number;
  imageUrl: string;
  categoryId: number | null;
  markers: EditorMarker[];
};

export type MarkerHandle = 'label' | 'point';
