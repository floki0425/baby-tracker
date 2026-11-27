import { Text, type TextProps } from 'react-native';

import { Type, type ThemeColor, type TypeStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: TypeStyle;
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'body', themeColor = 'text', ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return <Text style={[Type[type], { color: theme[themeColor] }, style]} {...rest} />;
}
