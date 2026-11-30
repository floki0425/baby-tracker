import { useWindowDimensions } from 'react-native';

/**
 * True at the largest Dynamic Type sizes (xxxLarge and the Accessibility sizes, about 1.35x and up),
 * where side-by-side layouts stack so words aren't broken mid-letter (PRD AC-25).
 */
export const useLargeText = () => useWindowDimensions().fontScale >= 1.35;
