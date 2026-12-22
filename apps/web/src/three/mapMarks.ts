/**
 * Things of the moment to show on the small map of the walk (a treasure, the start of a course): whoever draws them on
 * the island puts them here and takes them away. Read a few times a second, so it lives outside React.
 */
export interface MapMark {
  x: number;
  z: number;
  icon: string;
  /** Stays on the rim when it is out of the picture, to show the way. */
  far?: boolean;
}
export const mapMarks = new Map<string, MapMark>();
