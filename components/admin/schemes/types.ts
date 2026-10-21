export type MarkerSide = 'L' | 'R';

export type EditorMarker = {
  key: string;
  labelX: number;
  labelY: number;
  pointX: number;
  pointY: number;
  side: MarkerSide | null;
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
