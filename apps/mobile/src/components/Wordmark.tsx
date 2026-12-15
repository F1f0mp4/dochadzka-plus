import { Text, View } from 'react-native';
import { colors, fontFamily } from '@/theme';

/** "Dochádzka" + a lime "+" tile, as on the landing page. */
export function Wordmark({ brand, size = 22 }: { brand: string; size?: number }) {
  const plus = brand.endsWith('+');
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center' }}
      accessible
      accessibilityRole="header"
      accessibilityLabel={brand}
    >
      <Text
        style={{
          fontFamily: fontFamily.headingBold,
          fontSize: size,
          letterSpacing: -size * 0.04,
          color: colors.text,
        }}
      >
        {plus ? brand.slice(0, -1) : brand}
      </Text>
      {plus && (
        <View
          style={{
            marginLeft: 3,
            width: size * 0.95,
            height: size * 0.95,
            borderRadius: 5,
            backgroundColor: colors.lime,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontFamily: fontFamily.headingBold,
              fontSize: size * 0.8,
              lineHeight: size * 0.95,
              color: colors.onLime,
            }}
          >
            +
          </Text>
        </View>
      )}
    </View>
  );
}
