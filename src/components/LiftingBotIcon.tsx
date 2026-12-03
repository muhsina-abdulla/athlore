import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, size as sizes, type ColorName } from '@/theme/tokens';

// Athlore's Ask icon: a little robot proudly standing over its dumbbell. Drawn as a line
// icon on a 24-point grid so it matches the other tab icons.
export function LiftingBotIcon({
  size = sizes.iconLg,
  color = 'textSecondary',
}: {
  size?: number;
  color?: ColorName;
}) {
  const stroke = colors[color];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden>
      <Rect x={7} y={3.5} width={10} height={8.5} rx={3} stroke={stroke} strokeWidth={1.9} />
      <Circle cx={10.2} cy={7.6} r={1} fill={stroke} />
      <Circle cx={13.8} cy={7.6} r={1} fill={stroke} />
      <Path
        d="M7 18H17M7 15.6v4.8M17 15.6v4.8M4.8 16.8v2.4M19.2 16.8v2.4"
        stroke={stroke}
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </Svg>
  );
}
