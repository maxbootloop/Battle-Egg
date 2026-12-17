// ============================================================================
// BattleEgg Portal - Procedural SVG Playing Cards Generator
// 2D flat cartoon style, bold #2D3748 outline, rounded corners, mobile-friendly
// ============================================================================

const STROKE = '#2D3748';

function getSuitColor(suit) {
  return suit === 'hearts' || suit === 'diamonds' ? '#F56565' : '#2D3748';
}

/**
 * Returns chibi/rounded SVG path(s) for a suit centered around (50, 70) or scaled.
 */
function getSuitIconGroup(suit, color, cx = 50, cy = 70, scale = 1) {
  let shape = '';
  if (suit === 'hearts') {
    shape = `
      <path d="M0 16 C-16 6, -24 -8, -14 -18 C-7 -24, 0 -18, 0 -11 C0 -18, 7 -24, 14 -18 C24 -8, 16 6, 0 16 Z"
            fill="${color}" stroke="${STROKE}" stroke-width="${2.6 / scale}" stroke-linejoin="round" />
      <ellipse cx="-8" cy="-11" rx="3" ry="1.8" transform="rotate(-30 -8 -11)" fill="#FFFFFF" opacity="0.55" />
    `;
  } else if (suit === 'diamonds') {
    shape = `
      <path d="M0 -20 Q8 -8 18 0 Q8 8 0 20 Q-8 8 -18 0 Q-8 -8 0 -20 Z"
            fill="${color}" stroke="${STROKE}" stroke-width="${2.6 / scale}" stroke-linejoin="round" />
      <ellipse cx="-4" cy="-7" rx="2.5" ry="4" transform="rotate(20 -4 -7)" fill="#FFFFFF" opacity="0.45" />
    `;
  } else if (suit === 'spades') {
    shape = `
      <path d="M0 -20 C12 -10, 21 2, 13 11 C7 16, 2 12, 1 9 L5 19 L-5 19 L-1 9 C-2 12, -7 16, -13 11 C-21 2, -12 -10, 0 -20 Z"
            fill="${color}" stroke="${STROKE}" stroke-width="${2.6 / scale}" stroke-linejoin="round" />
      <ellipse cx="-6" cy="-2" rx="2.4" ry="4" transform="rotate(20 -6 -2)" fill="#FFFFFF" opacity="0.28" />
    `;
  } else {
    // clubs
    shape = `
      <path d="M0 -18 C6 -18, 10 -13, 9 -7 C15 -8, 20 -3, 18 4 C16 10, 9 12, 3 8 L6 19 L-6 19 L-3 8 C-9 12, -16 10, -18 4 C-20 -3, -15 -8, -9 -7 C-10 -13, -6 -18, 0 -18 Z"
            fill="${color}" stroke="${STROKE}" stroke-width="${2.6 / scale}" stroke-linejoin="round" />
    `;
  }
  return `<g transform="translate(${cx}, ${cy}) scale(${scale})">${shape}</g>`;
}

/**
 * 1. Solitaire Card Front SVG (viewBox="0 0 100 140")
 */
export function getCardFrontSVG(suit = 'hearts', rank = 'A') {
  const color = getSuitColor(suit);
  const rankStr = String(rank).toUpperCase();
  const isRoyal = ['J', 'Q', 'K'].includes(rankStr);

  const royalBadge = isRoyal
    ? `
      <rect x="21" y="34" width="58" height="72" rx="8" fill="#FFFBEB" stroke="${color}" stroke-width="2" stroke-dasharray="4 3" />
      <path d="M36 47 L40 37 L50 43 L60 37 L64 47 Z" fill="#ECC94B" stroke="${STROKE}" stroke-width="2.2" stroke-linejoin="round" />
    `
    : '';

  const fontSize = rankStr === '10' ? '16' : '18';

  return `
    <svg viewBox="0 0 100 140" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg" aria-label="${rankStr} of ${suit}">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#FFFFFF" stroke="${STROKE}" stroke-width="3" />
      ${royalBadge}

      <!-- Top-Left Rank & Mini Suit -->
      <text x="14" y="23" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="${fontSize}" fill="${color}">${rankStr}</text>
      ${getSuitIconGroup(suit, color, 14, 34, 0.34)}

      <!-- Center Chibi Suit -->
      ${getSuitIconGroup(suit, color, 50, isRoyal ? 76 : 70, isRoyal ? 0.95 : 1.15)}

      <!-- Bottom-Right Rank & Mini Suit (rotated 180) -->
      <g transform="rotate(180 50 70)">
        <text x="14" y="23" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="${fontSize}" fill="${color}">${rankStr}</text>
        ${getSuitIconGroup(suit, color, 14, 34, 0.34)}
      </g>
    </svg>
  `.trim();
}

/**
 * 2. Card Back SVG (Themes: 'classic' | 'gold' | 'galaxy')
 */
export function getCardBackSVG(theme = 'classic') {
  const uid = theme + '_' + Math.random().toString(36).slice(2, 6);

  if (theme === 'gold') {
    return `
      <svg viewBox="0 0 100 140" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg" aria-label="Card Back Gold">
        <rect x="2" y="2" width="96" height="136" rx="10" fill="#ECC94B" stroke="${STROKE}" stroke-width="3" />
        <rect x="10" y="10" width="80" height="120" rx="7" fill="#F6AD55" stroke="${STROKE}" stroke-width="2.5" />
        <rect x="16" y="16" width="68" height="108" rx="5" fill="#FEFCBF" stroke="${STROKE}" stroke-width="2" stroke-dasharray="5 3" />
        <!-- Center Star -->
        <path d="M50 44 L56 60 L73 61 L60 72 L64 89 L50 79 L36 89 L40 72 L27 61 L44 60 Z"
              fill="#ECC94B" stroke="${STROKE}" stroke-width="2.8" stroke-linejoin="round" />
        <circle cx="26" cy="26" r="3" fill="#ECC94B" stroke="${STROKE}" stroke-width="1.5" />
        <circle cx="74" cy="26" r="3" fill="#ECC94B" stroke="${STROKE}" stroke-width="1.5" />
        <circle cx="26" cy="114" r="3" fill="#ECC94B" stroke="${STROKE}" stroke-width="1.5" />
        <circle cx="74" cy="114" r="3" fill="#ECC94B" stroke="${STROKE}" stroke-width="1.5" />
      </svg>
    `.trim();
  }

  if (theme === 'galaxy') {
    return `
      <svg viewBox="0 0 100 140" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg" aria-label="Card Back Galaxy">
        <rect x="2" y="2" width="96" height="136" rx="10" fill="#553C9A" stroke="${STROKE}" stroke-width="3" />
        <rect x="10" y="10" width="80" height="120" rx="7" fill="#44337A" stroke="#D6BCFA" stroke-width="2" />
        <!-- Star dots -->
        <circle cx="24" cy="26" r="2.2" fill="#FBD38D" />
        <circle cx="74" cy="30" r="1.8" fill="#FFFFFF" />
        <circle cx="28" cy="108" r="2" fill="#FFFFFF" />
        <circle cx="72" cy="112" r="2.4" fill="#FBD38D" />
        <circle cx="78" cy="70" r="1.6" fill="#D6BCFA" />
        <circle cx="22" cy="68" r="1.6" fill="#D6BCFA" />
        <!-- Crescent Moon -->
        <path d="M58 46 C44 46, 36 58, 36 70 C36 82, 44 94, 58 94 C49 88, 46 79, 46 70 C46 61, 49 52, 58 46 Z"
              fill="#F6E05E" stroke="${STROKE}" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M64 56 L66 61 L71 63 L66 65 L64 70 L62 65 L57 63 L62 61 Z" fill="#FFFFFF" />
      </svg>
    `.trim();
  }

  // 'classic' theme: Sky blue with white diagonal stripes & mini egg center
  return `
    <svg viewBox="0 0 100 140" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg" aria-label="Card Back Classic">
      <defs>
        <pattern id="diag_${uid}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke="#FFFFFF" stroke-width="4" opacity="0.28" />
        </pattern>
      </defs>
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#4299E1" stroke="${STROKE}" stroke-width="3" />
      <rect x="9" y="9" width="82" height="122" rx="7" fill="url(#diag_${uid})" stroke="#FFFFFF" stroke-width="2.2" />
      <circle cx="50" cy="70" r="20" fill="#EBF8FF" stroke="${STROKE}" stroke-width="2.5" />
      <!-- Mini Egg Icon -->
      <path d="M50 56 C58 56, 61 67, 60 75 C59 80, 55 83, 50 83 C45 83, 41 80, 40 75 C39 67, 42 56, 50 56 Z"
            fill="#FFFDF7" stroke="${STROKE}" stroke-width="2.5" />
      <circle cx="53" cy="64" r="2" fill="#FF8A65" />
    </svg>
  `.trim();
}

export const MEMORY_ICONS = [
  {
    id: 'star',
    name: 'Bintang',
    bg: '#FEF9C3',
    svg: `<path d="M50 38 L57 54 L74 56 L61 67 L65 84 L50 75 L35 84 L39 67 L26 56 L43 54 Z" fill="#FACC15" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/>`,
  },
  {
    id: 'apple',
    name: 'Apel',
    bg: '#FEE2E2',
    svg: `<path d="M50 48 C40 42, 30 50, 32 65 C34 78, 43 84, 50 81 C57 84, 66 78, 68 65 C70 50, 60 42, 50 48 Z" fill="#F56565" stroke="${STROKE}" stroke-width="3"/><path d="M50 46 Q53 36 60 36" fill="none" stroke="${STROKE}" stroke-width="3" stroke-linecap="round"/><ellipse cx="56" cy="40" rx="5" ry="3" fill="#48BB78" stroke="${STROKE}" stroke-width="2"/>`,
  },
  {
    id: 'fish',
    name: 'Ikan',
    bg: '#E0F2FE',
    svg: `<path d="M36 62 C44 46, 64 46, 72 62 C64 78, 44 78, 36 62 Z" fill="#38BDF8" stroke="${STROKE}" stroke-width="3"/><path d="M70 62 L82 52 L82 72 Z" fill="#F6AD55" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><circle cx="46" cy="59" r="3" fill="${STROKE}"/>`,
  },
  {
    id: 'crown',
    name: 'Mahkota',
    bg: '#FEF3C7',
    svg: `<path d="M28 76 L26 48 L41 60 L50 42 L59 60 L74 48 L72 76 Z" fill="#ECC94B" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="66" r="3.5" fill="#F56565"/>`,
  },
  {
    id: 'mushroom',
    name: 'Jamur',
    bg: '#FCE7F3',
    svg: `<rect x="42" y="62" width="16" height="20" rx="5" fill="#FFFDF7" stroke="${STROKE}" stroke-width="3"/><path d="M26 64 C26 42, 74 42, 74 64 Z" fill="#F56565" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><circle cx="42" cy="53" r="4" fill="#FFFFFF"/><circle cx="58" cy="55" r="3.2" fill="#FFFFFF"/>`,
  },
  {
    id: 'bolt',
    name: 'Petir',
    bg: '#FEF08A',
    svg: `<path d="M55 36 L34 64 L49 64 L44 88 L68 57 L52 57 Z" fill="#F59E0B" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/>`,
  },
  {
    id: 'moon',
    name: 'Bulan',
    bg: '#EDE9FE',
    svg: `<path d="M58 40 C42 42, 34 55, 36 69 C38 81, 49 88, 62 86 C52 81, 48 72, 48 63 C48 54, 52 45, 58 40 Z" fill="#FBBF24" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/>`,
  },
  {
    id: 'heart',
    name: 'Hati',
    bg: '#FFE4E6',
    svg: `<path d="M50 82 C30 70, 24 54, 34 44 C41 37, 48 42, 50 49 C52 42, 59 37, 66 44 C76 54, 70 70, 50 82 Z" fill="#FB7185" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/>`,
  },
  {
    id: 'gem',
    name: 'Permata',
    bg: '#CCFBF1',
    svg: `<path d="M35 45 L65 45 L75 58 L50 84 L25 58 Z" fill="#2DD4BF" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><path d="M25 58 L75 58 M35 45 L50 84 L65 45" fill="none" stroke="${STROKE}" stroke-width="2"/>`,
  },
  {
    id: 'fire',
    name: 'Api',
    bg: '#FFEDD5',
    svg: `<path d="M50 36 C64 49, 72 62, 66 75 C62 83, 38 83, 34 75 C28 62, 37 50, 44 46 C44 54, 49 54, 50 36 Z" fill="#FB923C" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><path d="M50 58 C56 64, 57 74, 50 77 C43 74, 44 64, 50 58 Z" fill="#FDE047"/>`,
  },
  {
    id: 'leaf',
    name: 'Daun',
    bg: '#DCFCE7',
    svg: `<path d="M30 78 C30 50, 52 38, 72 40 C72 62, 58 80, 30 78 Z" fill="#4ADE80" stroke="${STROKE}" stroke-width="3" stroke-linejoin="round"/><path d="M28 80 L58 52" fill="none" stroke="${STROKE}" stroke-width="2.8" stroke-linecap="round"/>`,
  },
  {
    id: 'coin',
    name: 'Koin',
    bg: '#FEF9C3',
    svg: `<circle cx="50" cy="62" r="22" fill="#FACC15" stroke="${STROKE}" stroke-width="3"/><circle cx="50" cy="62" r="14" fill="#FDE047" stroke="${STROKE}" stroke-width="2"/><rect x="47" y="54" width="6" height="16" rx="2" fill="${STROKE}"/>`,
  },
];

/**
 * 3. Memory Card SVG (12 distinct pastel icons, or backTheme when unflipped)
 */
export function getMemoryCardSVG(iconId, isFlipped = false, backTheme = 'classic') {
  if (!isFlipped) {
    return getCardBackSVG(backTheme);
  }

  const icon =
    typeof iconId === 'number'
      ? MEMORY_ICONS[iconId % MEMORY_ICONS.length]
      : MEMORY_ICONS.find((m) => m.id === iconId) || MEMORY_ICONS[0];

  return `
    <svg viewBox="0 0 100 140" class="w-full h-full select-none" xmlns="http://www.w3.org/2000/svg" aria-label="Memory ${icon.name}">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="${icon.bg}" stroke="${STROKE}" stroke-width="3" />
      <rect x="9" y="9" width="82" height="122" rx="7" fill="#FFFFFF" opacity="0.55" />
      <g transform="translate(0, 8)">${icon.svg}</g>
    </svg>
  `.trim();
}
