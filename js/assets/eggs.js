// ============================================================================
// BattleEgg Portal - Procedural SVG Egg Avatar Generator (Stage 1 - Stage 5)
// 2D flat/paper-cutout cartoon style inspired by early 2000s casual portals
// ============================================================================
/**
 * Generates an inline SVG string for an Egg Avatar (Stage 1 to 5).
 * @param {number} stage - Evolution stage (1..5)
 * @param {string} skinColor - Base eggshell color
 * @param {string} accentColor - Spots / accessory accent color
 * @returns {string} Inline SVG markup (viewBox="0 0 120 120")
 */
export function getEggSVG(stage = 1, skinColor = '#FFFDF7', accentColor = '#FF8A65') {
  const s = Math.min(5, Math.max(1, Number(stage) || 1));
  const stroke = '#2D3748';
  const sw = '3.5';
  const commonStroke = `stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const groundShadow = `<ellipse cx="60" cy="109" rx="${s === 5 ? 30 : 28}" ry="5.5" fill="#1A202C" opacity="0.16"/>`;
  const eggOutlinePath = 'M60 18 C83 18, 94 52, 91 77 C88 95, 76 104, 60 104 C44 104, 32 95, 29 77 C26 52, 37 18, 60 18 Z';
  const eggShading = `<path d="M84 48 C90 66, 86 91, 68 99 C79 90, 82 68, 79 48 Z" fill="#000000" opacity="0.07"/><path d="M44 30 C39 36, 37 45, 38 52" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.75"/>`;
  const spots = `<ellipse cx="44" cy="76" rx="5.5" ry="7" transform="rotate(-18 44 76)" fill="${accentColor}" opacity="0.88"/><ellipse cx="77" cy="70" rx="6" ry="5" transform="rotate(20 77 70)" fill="${accentColor}" opacity="0.88"/><circle cx="62" cy="88" r="4" fill="${accentColor}" opacity="0.88"/><circle cx="72" cy="34" r="3.5" fill="${accentColor}" opacity="0.85"/>`;

  if (s === 1) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 1: Telur Utuh">${groundShadow}<g class="egg-body"><path d="${eggOutlinePath}" fill="${skinColor}" ${commonStroke}/>${spots}${eggShading}</g></svg>`;
  }

  if (s === 2) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 2: Telur Retak Mengintip">
      ${groundShadow}
      <g class="egg-body">
        <path d="${eggOutlinePath}" fill="${skinColor}" ${commonStroke}/>
        <ellipse cx="42" cy="82" rx="5" ry="6" transform="rotate(-15 42 82)" fill="${accentColor}" opacity="0.85"/>
        <ellipse cx="78" cy="80" rx="5.5" ry="4.5" transform="rotate(18 78 80)" fill="${accentColor}" opacity="0.85"/>
        ${eggShading}
        <path d="M32 54 L43 47 L52 55 L61 46 L70 55 L79 47 L88 54 L84 69 L72 64 L61 71 L49 64 L36 69 Z" fill="#1A202C" ${commonStroke}/>
        <g class="egg-eyes">
          <ellipse cx="42" cy="64" rx="4.2" ry="2.2" fill="#FBB6CE" opacity="0.85"/>
          <ellipse cx="78" cy="64" rx="4.2" ry="2.2" fill="#FBB6CE" opacity="0.85"/>
          <circle cx="50" cy="58" r="5.5" fill="#FFFFFF"/>
          <circle cx="70" cy="58" r="5.5" fill="#FFFFFF"/>
          <circle cx="51" cy="58" r="3.4" fill="#1A202C"/>
          <circle cx="71" cy="58" r="3.4" fill="#1A202C"/>
          <circle cx="52.5" cy="56.5" r="1.4" fill="#FFFFFF"/>
          <circle cx="72.5" cy="56.5" r="1.4" fill="#FFFFFF"/>
        </g>
      </g>
    </svg>`;
  }

  if (s === 3) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 3: Telur Berkaki dan Bertangan">
      ${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <path d="M48 93 L45 104 M45 104 L38 106 M45 104 L45 108 M45 104 L51 106" fill="none" stroke="#F6AD55" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M48 93 L45 104 M45 104 L38 106 M45 104 L45 108 M45 104 L51 106" fill="none" ${commonStroke}/>
          <path d="M72 93 L75 104 M75 104 L69 106 M75 104 L75 108 M75 104 L82 106" fill="none" stroke="#F6AD55" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M72 93 L75 104 M75 104 L69 106 M75 104 L75 108 M75 104 L82 106" fill="none" ${commonStroke}/>
        </g>
        <g class="egg-wings">
          <path d="M31 64 C16 56, 15 72, 29 74 Z" fill="#FBD38D" ${commonStroke}/>
          <path d="M89 64 C104 56, 105 72, 91 74 Z" fill="#FBD38D" ${commonStroke}/>
        </g>
        <path d="M60 18 C83 18, 93 50, 90 74 L82 88 L72 79 L61 91 L49 79 L38 89 L30 74 C27 50, 37 18, 60 18 Z" fill="${skinColor}" ${commonStroke}/>
        <circle cx="76" cy="34" r="3.8" fill="${accentColor}" opacity="0.85"/>
        <ellipse cx="42" cy="75" rx="4.5" ry="5" fill="${accentColor}" opacity="0.85"/>
        <path d="M44 29 C39 35, 37 42, 38 49" fill="none" stroke="#FFFFFF" stroke-width="3.8" stroke-linecap="round" opacity="0.75"/>
        <path d="M33 52 L44 45 L53 53 L62 44 L71 53 L80 46 L87 52 L83 66 L72 61 L60 68 L48 61 L36 66 Z" fill="#1A202C" ${commonStroke}/>
        <g class="egg-eyes">
          <circle cx="50" cy="56" r="5.2" fill="#FFFFFF"/>
          <circle cx="70" cy="56" r="5.2" fill="#FFFFFF"/>
          <circle cx="51" cy="56" r="3.2" fill="#1A202C"/>
          <circle cx="71" cy="56" r="3.2" fill="#1A202C"/>
          <circle cx="52.5" cy="54.5" r="1.3" fill="#FFFFFF"/>
          <circle cx="72.5" cy="54.5" r="1.3" fill="#FFFFFF"/>
        </g>
      </g>
    </svg>`;
  }

  if (s === 4) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 4: Anak Hewan Berkerudung Cangkang">
      ${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <ellipse cx="45" cy="103" rx="9" ry="4.5" fill="#F6AD55" ${commonStroke}/>
          <ellipse cx="75" cy="103" rx="9" ry="4.5" fill="#F6AD55" ${commonStroke}/>
        </g>
        <g class="egg-wings">
          <path d="M32 68 C16 62, 16 79, 32 81 Z" fill="#FBD38D" ${commonStroke}/>
          <path d="M88 68 C104 62, 104 79, 88 81 Z" fill="#FBD38D" ${commonStroke}/>
        </g>
        <circle cx="60" cy="66" r="29" fill="#FBD38D" ${commonStroke}/>
        <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="${skinColor}" ${commonStroke}/>
        <circle cx="46" cy="87" r="3.5" fill="${accentColor}" opacity="0.85"/>
        <circle cx="73" cy="88" r="3" fill="${accentColor}" opacity="0.85"/>
        <g class="egg-eyes">
          <ellipse cx="42" cy="63" rx="4.5" ry="2.5" fill="#F687B3" opacity="0.65"/>
          <ellipse cx="78" cy="63" rx="4.5" ry="2.5" fill="#F687B3" opacity="0.65"/>
          <circle cx="48" cy="56" r="4.5" fill="#1A202C"/>
          <circle cx="72" cy="56" r="4.5" fill="#1A202C"/>
          <circle cx="49.5" cy="54.2" r="1.6" fill="#FFFFFF"/>
          <circle cx="73.5" cy="54.2" r="1.6" fill="#FFFFFF"/>
        </g>
        <path d="M55 61 L60 68 L65 61 Z" fill="#F6AD55" ${commonStroke}/>
        <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="${skinColor}" ${commonStroke}/>
        <circle cx="71" cy="28" r="3.6" fill="${accentColor}" opacity="0.85"/>
        <path d="M44 26 C40 31, 39 36, 40 40" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
      </g>
    </svg>`;
  }

  // Stage 5: Mini Dragon / Phoenix Master
  return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 5: Makhluk Evolusi Master">
    ${groundShadow}
    <g class="egg-body">
      <g class="egg-wings">
        <path d="M33 62 C10 44, 8 64, 24 73 C14 75, 18 84, 34 78 Z" fill="${accentColor}" ${commonStroke}/>
        <path d="M87 62 C110 44, 112 64, 96 73 C106 75, 102 84, 86 78 Z" fill="${accentColor}" ${commonStroke}/>
      </g>
      <path d="M82 86 C98 86, 104 75, 97 70 C93 76, 88 79, 82 79 Z" fill="${accentColor}" ${commonStroke}/>
      <g class="egg-feet">
        <ellipse cx="47" cy="103" rx="8.5" ry="4.5" fill="#F6AD55" ${commonStroke}/>
        <ellipse cx="73" cy="103" rx="8.5" ry="4.5" fill="#F6AD55" ${commonStroke}/>
      </g>
      <path d="M44 37 L38 25 L51 33 Z" fill="${accentColor}" ${commonStroke}/>
      <path d="M76 37 L82 25 L69 33 Z" fill="${accentColor}" ${commonStroke}/>
      <path d="M60 32 C79 32, 88 50, 86 74 C84 91, 74 99, 60 99 C46 99, 36 91, 34 74 C32 50, 41 32, 60 32 Z" fill="${skinColor === '#FFFDF7' ? '#FEF08A' : skinColor}" ${commonStroke}/>
      <ellipse cx="60" cy="80" rx="16" ry="14" fill="#FFFDF7" opacity="0.85"/>
      <path d="M37 64 L46 72 L53 65 L60 73 L67 65 L74 72 L83 64" fill="none" stroke="#ECC94B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M37 64 L46 72 L53 65 L60 73 L67 65 L74 72 L83 64" fill="none" ${commonStroke}/>
      <g class="egg-eyes">
        <ellipse cx="43" cy="56" rx="4" ry="2.2" fill="#F687B3" opacity="0.7"/>
        <ellipse cx="77" cy="56" rx="4" ry="2.2" fill="#F687B3" opacity="0.7"/>
        <circle cx="49" cy="50" r="4.5" fill="#1A202C"/>
        <circle cx="71" cy="50" r="4.5" fill="#1A202C"/>
        <circle cx="50.5" cy="48.2" r="1.6" fill="#FFFFFF"/>
        <circle cx="72.5" cy="48.2" r="1.6" fill="#FFFFFF"/>
      </g>
      <path d="M55 56 Q60 61 65 56" fill="none" ${commonStroke}/>
      <path d="M46 21 L49 9 L60 15 L71 9 L74 21 Z" fill="#ECC94B" ${commonStroke}/>
      <path d="M27 22 L29 16 L31 22 L37 24 L31 26 L29 32 L27 26 L21 24 Z" fill="#ECC94B" stroke="#2D3748" stroke-width="1.5"/>
      <path d="M92 18 L93.5 13 L95 18 L100 19.5 L95 21 L93.5 26 L92 21 L87 19.5 Z" fill="#ECC94B" stroke="#2D3748" stroke-width="1.5"/>
    </g>
  </svg>`;
}