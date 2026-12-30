import { View } from 'react-native';
import { Avatar } from 'react-native-paper';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

/** Built-in avatar icons (Material Community Icons names), grouped loosely by theme. */
export const AVATAR_ICONS = [
  // Animals
  'cat',
  'dog',
  'penguin',
  'rabbit',
  'owl',
  'panda',
  'koala',
  'unicorn',
  'fish',
  'bee',
  'butterfly',
  'turtle',
  'snake',
  'dolphin',
  'duck',
  'bird',
  'horse',
  'pig',
  'cow',
  'ladybug',
  'jellyfish',
  'elephant',
  'shark',
  'sheep',
  'kangaroo',
  'snail',
  'tortoise',
  'spider',
  'bat',
  'teddy-bear',
  'paw',
  // Sports
  'basketball',
  'soccer',
  'tennis',
  'football',
  'baseball',
  'volleyball',
  'bike',
  'run',
  'swim',
  'hiking',
  'ski',
  'skateboard',
  'dumbbell',
  'yoga',
  'karate',
  'golf',
  'bowling',
  'billiards',
  'hockey-sticks',
  'boxing-glove',
  'surfing',
  'rowing',
  'weight-lifter',
  // Food
  'pizza',
  'coffee',
  'ice-cream',
  'cupcake',
  'hamburger',
  'taco',
  'food-apple',
  'fruit-watermelon',
  'cookie',
  'cheese',
  'noodles',
  'popcorn',
  'carrot',
  'fruit-cherries',
  'fruit-grapes',
  // Nature
  'cactus',
  'flower',
  'tree',
  'leaf',
  'mushroom',
  'weather-sunny',
  'moon-waning-crescent',
  'snowflake',
  'fire',
  'earth',
  'flower-tulip',
  'sprout',
  'pine-tree',
  'clover',
  'cloud',
  'waves',
  'volcano',
  'campfire',
  'tent',
  // Fun
  'robot',
  'ghost',
  'alien',
  'ninja',
  'wizard-hat',
  'skull',
  'emoticon-cool',
  'emoticon-happy',
  'heart',
  'diamond-stone',
  'star',
  'crown',
  'lightning-bolt',
  'rocket-launch',
  'guitar-electric',
  'headphones',
  'music',
  'camera',
  'palette',
  'sword',
  'shield',
  'anchor',
  'airplane',
  'car-sports',
  'balloon',
  'party-popper',
  'magic-staff',
  'crystal-ball',
  'guitar-acoustic',
  'piano',
  'saxophone',
  'drama-masks',
  'kite',
  'sail-boat',
  'umbrella',
  // Games
  'card-ace',
  'card-king',
  'card-queen',
  'card-joker',
  'dice-5',
  'dice-multiple',
  'dice-d20',
  'chess-knight',
  'chess-queen',
  'chess-king',
  'gamepad-variant',
  'puzzle',
] as const;

type Props = { name: string; color: string; icon?: string | null; size?: number };

export function UserAvatar({ name, color, icon, size = 40 }: Props) {
  const card = icon ? CARDS[icon] : undefined;
  if (card) {
    return (
      <View
        accessible={false}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <PlayingCard card={card} color={color} size={size * 0.78} />
      </View>
    );
  }
  if (icon) {
    return <Avatar.Icon size={size} icon={icon} color="#FFFFFF" style={{ backgroundColor: color }} />;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
  return <Avatar.Text size={size} label={initials || '?'} color="#FFFFFF" style={{ backgroundColor: color }} />;
}

// ---------- Playing cards ----------
// Not in the icon font, so they're drawn: a white card, tipped a little, with its rank and suit (or the
// joker's hat) in the avatar's own colour. On a 24 × 24 grid, like the font's icons.

type Card = { rank?: string; pip: string };

const n = (v: number) => Math.round(v * 100) / 100;

function heart(cx: number, cy: number, h: number): string {
  return `M${n(cx)} ${n(cy + 0.9 * h)}C${n(cx - 1.2 * h)} ${n(cy)} ${n(cx - 1.1 * h)} ${n(cy - 1.2 * h)} ${n(cx)} ${n(cy - 0.5 * h)}C${n(cx + 1.1 * h)} ${n(cy - 1.2 * h)} ${n(cx + 1.2 * h)} ${n(cy)} ${n(cx)} ${n(cy + 0.9 * h)}Z`;
}

function spade(cx: number, cy: number, h: number): string {
  const leaf = `M${n(cx)} ${n(cy - 0.95 * h)}C${n(cx - 1.2 * h)} ${n(cy - 0.1 * h)} ${n(cx - 1.1 * h)} ${n(cy + 1.05 * h)} ${n(cx)} ${n(cy + 0.4 * h)}C${n(cx + 1.1 * h)} ${n(cy + 1.05 * h)} ${n(cx + 1.2 * h)} ${n(cy - 0.1 * h)} ${n(cx)} ${n(cy - 0.95 * h)}Z`;
  const stem = `M${n(cx)} ${n(cy + 0.2 * h)}L${n(cx - 0.5 * h)} ${n(cy + 1.15 * h)}L${n(cx + 0.5 * h)} ${n(cy + 1.15 * h)}Z`;
  return leaf + stem;
}

function diamond(cx: number, cy: number, h: number): string {
  return `M${n(cx)} ${n(cy - h)}L${n(cx + 0.72 * h)} ${n(cy)}L${n(cx)} ${n(cy + h)}L${n(cx - 0.72 * h)} ${n(cy)}Z`;
}

/** The joker's hat: a band, and three points, the outer two flopping over; bells are drawn as circles. */
const JESTER_HAT =
  'M8.6 15.4C8.4 11.6 8 9.2 6.4 10.9C8.4 7.6 10.2 9.2 10.7 11.5C10.8 9.2 11.2 7.6 12 6.6' +
  'C12.8 7.6 13.2 9.2 13.3 11.5C13.8 9.2 15.6 7.6 17.6 10.9C16 9.2 15.6 11.6 15.4 15.4Z' +
  'M8 15.9H16V17.7H8Z';
const JESTER_BELLS: [number, number][] = [
  [6.4, 10.9],
  [12, 6.6],
  [17.6, 10.9],
];

const CARDS: Record<string, Card> = {
  'card-ace': { rank: 'A', pip: spade(12, 15.6, 2.7) },
  'card-king': { rank: 'K', pip: heart(12, 15.9, 2.8) },
  'card-queen': { rank: 'Q', pip: diamond(12, 15.7, 2.9) },
  'card-joker': { pip: JESTER_HAT },
};

function PlayingCard({ card, color, size }: { card: Card; color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G rotation={-7} origin="12, 12">
        <Rect x={5} y={2.5} width={14} height={19} rx={2.2} fill="#FFFFFF" />
        {card.rank ? (
          <SvgText x={12} y={11.2} fontSize={8} fontWeight="800" textAnchor="middle" fill={color}>
            {card.rank}
          </SvgText>
        ) : null}
        <Path d={card.pip} fill={color} />
        {card.rank ? null : JESTER_BELLS.map(([cx, cy]) => <Circle key={cx} cx={cx} cy={cy} r={1.15} fill={color} />)}
      </G>
    </Svg>
  );
}
