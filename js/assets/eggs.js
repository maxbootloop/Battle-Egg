// ============================================================================
// BattleEgg Portal - Procedural 3D-Styled SVG Egg & Pet Generator
// Paths: classic (Dragon Master), capybara, duck, cat (Cozy Family)
// Lightweight inline SVG with dynamic shading overlays for Telegram Mini App
// ============================================================================

let _svgUid = 0;

export const EGG_PATHS = {
  classic: { id: 'classic', label: 'Classic (Dragon)' },
  capybara: { id: 'capybara', label: 'Capybara' },
  duck: { id: 'duck', label: 'Bebek' },
  cat: { id: 'cat', label: 'Kucing' },
};

function makeDefs(uid) {
  return `<defs>
    <radialGradient id="${uid}-shade" cx="34%" cy="28%" r="72%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.34"/>
      <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="82%" stop-color="#1A202C" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0.30"/>
    </radialGradient>
    <radialGradient id="${uid}-soft" cx="32%" cy="26%" r="70%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.26"/>
      <stop offset="55%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1A202C" stop-opacity="0.22"/>
    </radialGradient>
    <radialGradient id="${uid}-ground" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0F172A" stop-opacity="0.26"/>
      <stop offset="70%" stop-color="#0F172A" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${uid}-gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FEF08A"/>
      <stop offset="55%" stop-color="#ECC94B"/>
      <stop offset="100%" stop-color="#B7791F"/>
    </linearGradient>
    <linearGradient id="${uid}-gloss" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.15"/>
    </linearGradient>
  </defs>`;
}

/**
 * Generates an inline SVG string for an Egg / Pet Avatar (Stage 1 to 5).
 * @param {number} stage - Evolution stage (1..5)
 * @param {string} skinColor - Base eggshell / fur accent color
 * @param {string} accentColor - Spots / accessory accent color
 * @param {string} pathId - 'classic' | 'capybara' | 'duck' | 'cat'
 * @returns {string} Inline SVG markup (viewBox="0 0 120 120")
 */
export function getEggSVG(stage = 1, skinColor = '#FFFDF7', accentColor = '#FF8A65', pathId = 'classic') {
  const s = Math.min(5, Math.max(1, Number(stage) || 1));
  const path = EGG_PATHS[pathId] ? pathId : 'classic';
  const uid = `be${++_svgUid}`;

  const stroke = '#2D3748';
  const sw = '3.5';
  const cs = `stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const defs = makeDefs(uid);
  const groundShadow = `<ellipse class="egg-shadow" cx="60" cy="109" rx="${s === 5 ? 34 : 30}" ry="6.5" fill="url(#${uid}-ground)"/>`;

  const eggOutlinePath = 'M60 18 C83 18, 94 52, 91 77 C88 95, 76 104, 60 104 C44 104, 32 95, 29 77 C26 52, 37 18, 60 18 Z';
  const eggHighlight = `<ellipse cx="43" cy="40" rx="6" ry="12" transform="rotate(20 43 40)" fill="url(#${uid}-gloss)"/><circle cx="38" cy="57" r="2.6" fill="#FFFFFF" opacity="0.72"/>`;
  const eggRim = `<path d="M84 48 C90 66, 86 91, 68 99 C79 90, 82 68, 79 48 Z" fill="#0F172A" opacity="0.10"/>`;

  const spots = `<ellipse cx="44" cy="76" rx="5.5" ry="7" transform="rotate(-18 44 76)" fill="${accentColor}" opacity="0.9"/><ellipse cx="77" cy="70" rx="6" ry="5" transform="rotate(20 77 70)" fill="${accentColor}" opacity="0.9"/><circle cx="62" cy="88" r="4" fill="${accentColor}" opacity="0.9"/><circle cx="72" cy="34" r="3.5" fill="${accentColor}" opacity="0.88"/>`;

  // --------------------------------------------------------------------------
  // STAGE 1: Telur Utuh (3D Glossy Shell)
  // --------------------------------------------------------------------------
  if (s === 1) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 1: Telur Utuh">
      ${defs}${groundShadow}
      <g class="egg-body">
        <path d="${eggOutlinePath}" fill="${skinColor}"/>
        ${spots}
        <path d="${eggOutlinePath}" fill="url(#${uid}-shade)"/>
        ${eggRim}${eggHighlight}
        <path d="${eggOutlinePath}" fill="none" ${cs}/>
      </g>
    </svg>`;
  }

  // --------------------------------------------------------------------------
  // STAGE 2: Telur Retak Mengintip
  // --------------------------------------------------------------------------
  if (s === 2) {
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 2: Telur Retak Mengintip">
      ${defs}${groundShadow}
      <g class="egg-body">
        <path d="${eggOutlinePath}" fill="${skinColor}"/>
        <ellipse cx="42" cy="82" rx="5" ry="6" transform="rotate(-15 42 82)" fill="${accentColor}" opacity="0.88"/>
        <ellipse cx="78" cy="80" rx="5.5" ry="4.5" transform="rotate(18 78 80)" fill="${accentColor}" opacity="0.88"/>
        <path d="${eggOutlinePath}" fill="url(#${uid}-shade)"/>
        ${eggRim}${eggHighlight}
        <path d="${eggOutlinePath}" fill="none" ${cs}/>
        <path d="M32 54 L43 47 L52 55 L61 46 L70 55 L79 47 L88 54 L84 69 L72 64 L61 71 L49 64 L36 69 Z" fill="#1A202C" ${cs}/>
        <ellipse cx="42" cy="64" rx="4.2" ry="2.2" fill="#FBB6CE" opacity="0.88"/>
        <ellipse cx="78" cy="64" rx="4.2" ry="2.2" fill="#FBB6CE" opacity="0.88"/>
        <g class="egg-eyes">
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

  // --------------------------------------------------------------------------
  // STAGE 3: Telur Berkaki & Sayap Kecil
  // --------------------------------------------------------------------------
  if (s === 3) {
    const shellPath = 'M60 18 C83 18, 93 50, 90 74 L82 88 L72 79 L61 91 L49 79 L38 89 L30 74 C27 50, 37 18, 60 18 Z';
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 3: Telur Berkaki dan Bersayap">
      ${defs}${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <path d="M48 93 L45 104 M45 104 L38 106 M45 104 L45 108 M45 104 L51 106" fill="none" stroke="${stroke}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M48 93 L45 104 M45 104 L38 106 M45 104 L45 108 M45 104 L51 106" fill="none" stroke="#F6AD55" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M72 93 L75 104 M75 104 L69 106 M75 104 L75 108 M75 104 L82 106" fill="none" stroke="${stroke}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M72 93 L75 104 M75 104 L69 106 M75 104 L75 108 M75 104 L82 106" fill="none" stroke="#F6AD55" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <g class="egg-wing-l">
          <path d="M31 64 C16 56, 15 72, 29 74 Z" fill="#FBD38D"/>
          <path d="M31 64 C16 56, 15 72, 29 74 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <g class="egg-wing-r">
          <path d="M89 64 C104 56, 105 72, 91 74 Z" fill="#FBD38D"/>
          <path d="M89 64 C104 56, 105 72, 91 74 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <path d="${shellPath}" fill="${skinColor}"/>
        <circle cx="76" cy="34" r="3.8" fill="${accentColor}" opacity="0.88"/>
        <ellipse cx="42" cy="75" rx="4.5" ry="5" fill="${accentColor}" opacity="0.88"/>
        <path d="${shellPath}" fill="url(#${uid}-shade)"/>
        ${eggHighlight}
        <path d="${shellPath}" fill="none" ${cs}/>
        <path d="M33 52 L44 45 L53 53 L62 44 L71 53 L80 46 L87 52 L83 66 L72 61 L60 68 L48 61 L36 66 Z" fill="#1A202C" ${cs}/>
        <ellipse cx="42" cy="62" rx="4" ry="2" fill="#FBB6CE" opacity="0.82"/>
        <ellipse cx="78" cy="62" rx="4" ry="2" fill="#FBB6CE" opacity="0.82"/>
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

  // --------------------------------------------------------------------------
  // STAGE 4: Fase Tunas (Bercabang sesuai pathId)
  // --------------------------------------------------------------------------
  if (s === 4) {
    // 4A. COZY: CAPYBARA TUNAS
    if (path === 'capybara') {
      const capyFur = skinColor === '#FFFDF7' ? '#C08A5E' : skinColor;
      return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 4: Tunas Capybara">
        ${defs}${groundShadow}
        <g class="egg-body">
          <g class="egg-feet">
            <ellipse cx="45" cy="102" rx="9" ry="5" fill="#8C5A37"/>
            <ellipse cx="45" cy="102" rx="9" ry="5" fill="url(#${uid}-soft)" ${cs}/>
            <ellipse cx="75" cy="102" rx="9" ry="5" fill="#8C5A37"/>
            <ellipse cx="75" cy="102" rx="9" ry="5" fill="url(#${uid}-soft)" ${cs}/>
          </g>
          <circle cx="60" cy="68" r="29" fill="${capyFur}"/>
          <circle cx="60" cy="68" r="29" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="60" cy="70" rx="14" ry="10.5" fill="#E8C6A3"/>
          <ellipse cx="60" cy="70" rx="14" ry="10.5" fill="url(#${uid}-soft)" stroke="${stroke}" stroke-width="2.5"/>
          <ellipse cx="40" cy="65" rx="4.5" ry="2.4" fill="#F687B3" opacity="0.65"/>
          <ellipse cx="80" cy="65" rx="4.5" ry="2.4" fill="#F687B3" opacity="0.65"/>
          <g class="egg-eyes">
            <path d="M43 58 L51 58" stroke="#1A202C" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M69 58 L77 58" stroke="#1A202C" stroke-width="3.6" stroke-linecap="round"/>
          </g>
          <ellipse cx="60" cy="66" rx="4.2" ry="2.8" fill="#3D2618"/>
          <path d="M56 73 Q60 76 64 73" fill="none" stroke="#3D2618" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M31 76 L42 71 L51 79 L60 71 L69 79 L78 71 L89 76 C86 93, 74 99, 60 99 C46 99, 34 93, 31 76 Z" fill="${skinColor}"/>
          <path d="M31 76 L42 71 L51 79 L60 71 L69 79 L78 71 L89 76 C86 93, 74 99, 60 99 C46 99, 34 93, 31 76 Z" fill="url(#${uid}-shade)" ${cs}/>
          <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="${skinColor}"/>
          <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="47" cy="27" rx="4.5" ry="7" transform="rotate(24 47 27)" fill="url(#${uid}-gloss)"/>
          <circle cx="72" cy="29" r="3.6" fill="${accentColor}" opacity="0.9"/>
        </g>
      </svg>`;
    }

    // 4B. COZY: DUCK TUNAS
    if (path === 'duck') {
      const duckBody = skinColor === '#FFFDF7' ? '#FDE047' : skinColor;
      return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 4: Tunas Bebek">
        ${defs}${groundShadow}
        <g class="egg-body">
          <g class="egg-feet">
            <ellipse cx="45" cy="103" rx="10" ry="4.5" fill="#F97316"/>
            <ellipse cx="45" cy="103" rx="10" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
            <ellipse cx="75" cy="103" rx="10" ry="4.5" fill="#F97316"/>
            <ellipse cx="75" cy="103" rx="10" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
          </g>
          <g class="egg-wing-l">
            <path d="M32 68 C15 62, 16 79, 32 81 Z" fill="${duckBody}"/>
            <path d="M32 68 C15 62, 16 79, 32 81 Z" fill="url(#${uid}-soft)" ${cs}/>
          </g>
          <g class="egg-wing-r">
            <path d="M88 68 C105 62, 104 79, 88 81 Z" fill="${duckBody}"/>
            <path d="M88 68 C105 62, 104 79, 88 81 Z" fill="url(#${uid}-soft)" ${cs}/>
          </g>
          <circle cx="60" cy="65" r="28" fill="${duckBody}"/>
          <circle cx="60" cy="65" r="28" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="41" cy="64" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.65"/>
          <ellipse cx="79" cy="64" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.65"/>
          <g class="egg-eyes">
            <circle cx="48" cy="56" r="4.5" fill="#1A202C"/>
            <circle cx="72" cy="56" r="4.5" fill="#1A202C"/>
            <circle cx="49.5" cy="54.2" r="1.7" fill="#FFFFFF"/>
            <circle cx="73.5" cy="54.2" r="1.7" fill="#FFFFFF"/>
          </g>
          <ellipse cx="60" cy="65" rx="11" ry="5.5" fill="#FB923C"/>
          <ellipse cx="60" cy="65" rx="11" ry="5.5" fill="url(#${uid}-soft)" stroke="${stroke}" stroke-width="2.8"/>
          <path d="M51 65 Q60 68 69 65" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
          <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="${skinColor}"/>
          <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="url(#${uid}-shade)" ${cs}/>
          <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="${skinColor}"/>
          <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="47" cy="27" rx="4.5" ry="7" transform="rotate(24 47 27)" fill="url(#${uid}-gloss)"/>
        </g>
      </svg>`;
    }

    // 4C. COZY: CAT TUNAS
    if (path === 'cat') {
      const catFur = skinColor === '#FFFDF7' ? '#FDBA74' : skinColor;
      return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 4: Tunas Kucing">
        ${defs}${groundShadow}
        <g class="egg-body">
          <g class="egg-feet">
            <ellipse cx="46" cy="102" rx="8.5" ry="4.8" fill="#FFFDF7"/>
            <ellipse cx="46" cy="102" rx="8.5" ry="4.8" fill="url(#${uid}-soft)" ${cs}/>
            <ellipse cx="74" cy="102" rx="8.5" ry="4.8" fill="#FFFDF7"/>
            <ellipse cx="74" cy="102" rx="8.5" ry="4.8" fill="url(#${uid}-soft)" ${cs}/>
          </g>
          <path d="M33 43 L30 22 L49 34 Z" fill="${catFur}" ${cs}/>
          <path d="M87 43 L90 22 L71 34 Z" fill="${catFur}" ${cs}/>
          <path d="M36 40 L34 27 L45 34 Z" fill="#FBCFE8"/>
          <path d="M84 40 L86 27 L75 34 Z" fill="#FBCFE8"/>
          <circle cx="60" cy="66" r="29" fill="${catFur}"/>
          <circle cx="60" cy="66" r="29" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="42" cy="64" rx="4.5" ry="2.4" fill="#F472B6" opacity="0.65"/>
          <ellipse cx="78" cy="64" rx="4.5" ry="2.4" fill="#F472B6" opacity="0.65"/>
          <g class="egg-eyes">
            <circle cx="48" cy="56" r="4.6" fill="#1A202C"/>
            <circle cx="72" cy="56" r="4.6" fill="#1A202C"/>
            <circle cx="49.5" cy="54.2" r="1.7" fill="#FFFFFF"/>
            <circle cx="73.5" cy="54.2" r="1.7" fill="#FFFFFF"/>
          </g>
          <path d="M56 62 L64 62 L60 66 Z" fill="#FB7185"/>
          <path d="M53 67 Q56.5 71 60 67 Q63.5 71 67 67" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="${skinColor}"/>
          <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="url(#${uid}-shade)" ${cs}/>
          <ellipse cx="46" cy="87" rx="3.5" ry="3.5" fill="${accentColor}" opacity="0.88"/>
        </g>
      </svg>`;
    }

    // 4D. CLASSIC TUNAS
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 4: Anak Hewan Berkerudung Cangkang">
      ${defs}${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <ellipse cx="45" cy="103" rx="9" ry="4.5" fill="#F6AD55"/>
          <ellipse cx="45" cy="103" rx="9" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
          <ellipse cx="75" cy="103" rx="9" ry="4.5" fill="#F6AD55"/>
          <ellipse cx="75" cy="103" rx="9" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <g class="egg-wing-l">
          <path d="M32 68 C16 62, 16 79, 32 81 Z" fill="#FBD38D"/>
          <path d="M32 68 C16 62, 16 79, 32 81 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <g class="egg-wing-r">
          <path d="M88 68 C104 62, 104 79, 88 81 Z" fill="#FBD38D"/>
          <path d="M88 68 C104 62, 104 79, 88 81 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <circle cx="60" cy="66" r="29" fill="#FBD38D"/>
        <circle cx="60" cy="66" r="29" fill="url(#${uid}-shade)" ${cs}/>
        <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="${skinColor}"/>
        <path d="M32 76 L42 70 L51 78 L60 70 L69 78 L78 70 L88 76 C85 92, 74 98, 60 98 C46 98, 35 92, 32 76 Z" fill="url(#${uid}-shade)" ${cs}/>
        <circle cx="46" cy="87" r="3.5" fill="${accentColor}" opacity="0.88"/>
        <circle cx="73" cy="88" r="3" fill="${accentColor}" opacity="0.88"/>
        <ellipse cx="42" cy="63" rx="4.5" ry="2.5" fill="#F687B3" opacity="0.68"/>
        <ellipse cx="78" cy="63" rx="4.5" ry="2.5" fill="#F687B3" opacity="0.68"/>
        <g class="egg-eyes">
          <circle cx="48" cy="56" r="4.5" fill="#1A202C"/>
          <circle cx="72" cy="56" r="4.5" fill="#1A202C"/>
          <circle cx="49.5" cy="54.2" r="1.6" fill="#FFFFFF"/>
          <circle cx="73.5" cy="54.2" r="1.6" fill="#FFFFFF"/>
        </g>
        <path d="M55 61 L60 68 L65 61 Z" fill="#F6AD55" ${cs}/>
        <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="${skinColor}"/>
        <path d="M31 46 C33 23, 45 16, 60 16 C75 16, 87 23, 89 46 L79 40 L70 47 L60 39 L50 47 L41 40 Z" fill="url(#${uid}-shade)" ${cs}/>
        <circle cx="71" cy="28" r="3.6" fill="${accentColor}" opacity="0.88"/>
        <ellipse cx="47" cy="27" rx="4.5" ry="7" transform="rotate(24 47 27)" fill="url(#${uid}-gloss)"/>
      </g>
    </svg>`;
  }

  // --------------------------------------------------------------------------
  // STAGE 5: Wujud Akhir (Cozy Family + Classic Dragon Master)
  // --------------------------------------------------------------------------

  // 5A. COZY: ONSEN CAPYBARA — FIX: telinga naik ke cy=22 (tidak tertutup body) + syal dengan ujung menjuntai
  if (path === 'capybara') {
    const capyFur = skinColor === '#FFFDF7' ? '#C08A5E' : skinColor;
    const capyBody = 'M60 30 C83 30, 94 52, 92 78 C90 95, 77 102, 60 102 C43 102, 30 95, 28 78 C26 52, 37 30, 60 30 Z';
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 5: Onsen Capybara">
      ${defs}${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <ellipse cx="44" cy="102" rx="9.5" ry="5" fill="#7D4E2D"/>
          <ellipse cx="44" cy="102" rx="9.5" ry="5" fill="url(#${uid}-soft)" ${cs}/>
          <ellipse cx="76" cy="102" rx="9.5" ry="5" fill="#7D4E2D"/>
          <ellipse cx="76" cy="102" rx="9.5" ry="5" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <!-- Telinga di atas kepala (posisi baru: cy=22) -->
        <ellipse cx="36" cy="22" rx="7.5" ry="8.5" transform="rotate(-22 36 22)" fill="${capyFur}" ${cs}/>
        <ellipse cx="36" cy="23" rx="3.4" ry="4.6" transform="rotate(-22 36 23)" fill="#8B5E3C"/>
        <ellipse cx="84" cy="22" rx="7.5" ry="8.5" transform="rotate(22 84 22)" fill="${capyFur}" ${cs}/>
        <ellipse cx="84" cy="23" rx="3.4" ry="4.6" transform="rotate(22 84 23)" fill="#8B5E3C"/>
        <path d="${capyBody}" fill="${capyFur}"/>
        <ellipse cx="60" cy="84" rx="20" ry="13" fill="#E8C6A3" opacity="0.72"/>
        <path d="${capyBody}" fill="url(#${uid}-shade)" ${cs}/>
        <ellipse cx="44" cy="48" rx="6" ry="10" transform="rotate(22 44 48)" fill="url(#${uid}-gloss)" opacity="0.65"/>
        <!-- Moncong bulat 3D -->
        <ellipse cx="60" cy="64" rx="16.5" ry="12" fill="#E8C6A3"/>
        <ellipse cx="60" cy="64" rx="16.5" ry="12" fill="url(#${uid}-soft)" stroke="${stroke}" stroke-width="2.8"/>
        <ellipse cx="60" cy="59" rx="4.8" ry="3.2" fill="#3D2618"/>
        <path d="M60 62 L60 67 M54 68 Q60 72 66 68" fill="none" stroke="#3D2618" stroke-width="2.4" stroke-linecap="round"/>
        <ellipse cx="38" cy="62" rx="5" ry="2.6" fill="#F687B3" opacity="0.65"/>
        <ellipse cx="82" cy="62" rx="5" ry="2.6" fill="#F687B3" opacity="0.65"/>
        <g class="egg-eyes">
          <path d="M39 52 L48 52" stroke="#1A202C" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M72 52 L81 52" stroke="#1A202C" stroke-width="3.8" stroke-linecap="round"/>
        </g>
        <!-- Jeruk Yuzu 3D di atas kepala -->
        <circle cx="60" cy="16" r="9" fill="#FB923C"/>
        <circle cx="60" cy="16" r="9" fill="url(#${uid}-shade)" stroke="${stroke}" stroke-width="2.8"/>
        <ellipse cx="57" cy="12" rx="2.5" ry="1.8" transform="rotate(-25 57 12)" fill="#FFFFFF" opacity="0.8"/>
        <path d="M60 7 C64 1, 71 2, 69 8 C65 8, 62 7, 60 7 Z" fill="#4ADE80" stroke="${stroke}" stroke-width="2"/>
        <!-- Syal oranye penuh dengan ujung menjuntai -->
        <path d="M28 76 Q60 88 92 76 L92 85 Q60 97 28 85 Z" fill="#FB923C" ${cs}/>
        <path d="M78 85 L82 102 Q86 104 90 102 L86 85 Z" fill="#FB923C" ${cs}/>
        <path d="M80 94 L88 94" stroke="#EA580C" stroke-width="1.4" opacity="0.55"/>
      </g>
    </svg>`;
  }

  // 5B. COZY: GENTLEDUCK — FIX: sayap kecil, paruh + nostril, bowtie rounded
  if (path === 'duck') {
    const duckBody = skinColor === '#FFFDF7' ? '#FDE047' : skinColor;
    const duckShape = 'M60 28 C80 28, 88 47, 87 72 C86 92, 76 101, 60 101 C44 101, 34 92, 33 72 C32 47, 40 28, 60 28 Z';
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 5: Gentleduck">
      ${defs}${groundShadow}
      <g class="egg-body">
        <g class="egg-feet">
          <ellipse cx="46" cy="102" rx="11.5" ry="5" fill="#F97316"/>
          <ellipse cx="46" cy="102" rx="11.5" ry="5" fill="url(#${uid}-soft)" ${cs}/>
          <ellipse cx="74" cy="102" rx="11.5" ry="5" fill="#F97316"/>
          <ellipse cx="74" cy="102" rx="11.5" ry="5" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <!-- Sayap kecil (stub dekat tubuh) -->
        <g class="egg-wing-l">
          <path d="M34 70 Q27 66 28 75 Q30 81 36 79 Z" fill="${duckBody}"/>
          <path d="M34 70 Q27 66 28 75 Q30 81 36 79 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <g class="egg-wing-r">
          <path d="M86 70 Q93 66 92 75 Q90 81 84 79 Z" fill="${duckBody}"/>
          <path d="M86 70 Q93 66 92 75 Q90 81 84 79 Z" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <!-- Jambul bulu -->
        <path d="M54 29 C50 18, 60 15, 61 25 C64 17, 72 20, 66 29 Z" fill="${duckBody}" ${cs}/>
        <path d="${duckShape}" fill="${duckBody}"/>
        <ellipse cx="60" cy="83" rx="18" ry="13" fill="#FFFDF7" opacity="0.72"/>
        <path d="${duckShape}" fill="url(#${uid}-shade)" ${cs}/>
        <ellipse cx="45" cy="45" rx="5.5" ry="10" transform="rotate(20 45 45)" fill="url(#${uid}-gloss)" opacity="0.72"/>
        <ellipse cx="41" cy="59" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.68"/>
        <ellipse cx="79" cy="59" rx="4.5" ry="2.4" fill="#FB7185" opacity="0.68"/>
        <g class="egg-eyes">
          <circle cx="47" cy="51" r="4.8" fill="#1A202C"/>
          <circle cx="73" cy="51" r="4.8" fill="#1A202C"/>
          <circle cx="48.5" cy="49.2" r="1.8" fill="#FFFFFF"/>
          <circle cx="74.5" cy="49.2" r="1.8" fill="#FFFFFF"/>
        </g>
        <!-- Paruh lebar 3D + 2 nostril -->
        <ellipse cx="60" cy="60" rx="13.5" ry="7" fill="#FB923C"/>
        <ellipse cx="60" cy="60" rx="13.5" ry="7" fill="url(#${uid}-soft)" stroke="${stroke}" stroke-width="3"/>
        <path d="M49 60 Q60 65 71 60" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="55" cy="57" r="1.1" fill="${stroke}" opacity="0.85"/>
        <circle cx="65" cy="57" r="1.1" fill="${stroke}" opacity="0.85"/>
        <!-- Dasi kupu-kupu rounded -->
        <path d="M60 76 Q48 70 47 76 Q48 82 60 76 Z" fill="${accentColor}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M60 76 Q72 70 73 76 Q72 82 60 76 Z" fill="${accentColor}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="60" cy="76" r="4" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="2.4"/>
      </g>
    </svg>`;
  }

  // 5C. COZY: LUCKY MANEKI CAT — FIX: 3 kumis/sisi + paw 3 jari
  if (path === 'cat') {
    const catFur = skinColor === '#FFFDF7' ? '#FFF8EB' : skinColor;
    const catShape = 'M60 30 C81 30, 90 49, 88 74 C86 92, 76 101, 60 101 C44 101, 34 92, 32 74 C30 49, 39 30, 60 30 Z';
    return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 5: Lucky Maneki Cat">
      ${defs}${groundShadow}
      <g class="egg-body">
        <!-- Ekor melambai -->
        <path d="M84 88 C104 88, 108 68, 98 62 C92 68, 94 78, 84 81 Z" fill="${accentColor}" ${cs}/>
        <g class="egg-feet">
          <ellipse cx="46" cy="102" rx="9" ry="5" fill="#FFFDF7"/>
          <ellipse cx="46" cy="102" rx="9" ry="5" fill="url(#${uid}-soft)" ${cs}/>
          <ellipse cx="74" cy="102" rx="9" ry="5" fill="#FFFDF7"/>
          <ellipse cx="74" cy="102" rx="9" ry="5" fill="url(#${uid}-soft)" ${cs}/>
        </g>
        <!-- Telinga kucing -->
        <path d="M35 42 L31 18 L51 32 Z" fill="${catFur}" ${cs}/>
        <path d="M85 42 L89 18 L69 32 Z" fill="${catFur}" ${cs}/>
        <path d="M38 39 L35 24 L47 33 Z" fill="#FBCFE8"/>
        <path d="M82 39 L85 24 L73 33 Z" fill="#FBCFE8"/>
        <!-- Tangan kiri melambai + 3 jari -->
        <g class="egg-wing-l">
          <path d="M33 65 C18 60, 17 44, 28 43 C35 43, 35 55, 36 62 Z" fill="${catFur}"/>
          <path d="M33 65 C18 60, 17 44, 28 43 C35 43, 35 55, 36 62 Z" fill="url(#${uid}-soft)" ${cs}/>
          <path d="M22 50 Q23.5 47 25 50" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M27 50 Q28.5 47 30 50" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M32 50 Q33.5 47 35 50" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
        </g>
        <path d="${catShape}" fill="${catFur}"/>
        <!-- Bercak kening kucing -->
        <path d="M51 31 Q60 39 69 31 C65 30, 55 30, 51 31 Z" fill="${accentColor}" opacity="0.9"/>
        <ellipse cx="60" cy="83" rx="18" ry="12" fill="#FFFFFF" opacity="0.65"/>
        <path d="${catShape}" fill="url(#${uid}-shade)" ${cs}/>
        <ellipse cx="44" cy="46" rx="5.5" ry="9" transform="rotate(20 44 46)" fill="url(#${uid}-gloss)" opacity="0.72"/>
        <!-- Kumis 3 per sisi -->
        <g stroke="${stroke}" stroke-width="2.2" stroke-linecap="round">
          <path d="M39 56 L26 53"/>
          <path d="M39 60 L25 60"/>
          <path d="M39 64 L26 67"/>
          <path d="M81 56 L94 53"/>
          <path d="M81 60 L95 60"/>
          <path d="M81 64 L94 67"/>
        </g>
        <ellipse cx="41" cy="60" rx="4.5" ry="2.4" fill="#F472B6" opacity="0.68"/>
        <ellipse cx="79" cy="60" rx="4.5" ry="2.4" fill="#F472B6" opacity="0.68"/>
        <g class="egg-eyes">
          <circle cx="48" cy="52" r="4.6" fill="#1A202C"/>
          <circle cx="72" cy="52" r="4.6" fill="#1A202C"/>
          <circle cx="49.5" cy="50.2" r="1.7" fill="#FFFFFF"/>
          <circle cx="73.5" cy="50.2" r="1.7" fill="#FFFFFF"/>
        </g>
        <path d="M56 58 L64 58 L60 62 Z" fill="#FB7185"/>
        <path d="M52 63 Q56 67 60 63 Q64 67 68 63" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
        <!-- Kalung merah & lonceng emas -->
        <path d="M38 74 Q60 82 82 74" fill="none" stroke="${stroke}" stroke-width="10" stroke-linecap="round"/>
        <path d="M38 74 Q60 82 82 74" fill="none" stroke="#EF4444" stroke-width="5.2" stroke-linecap="round"/>
        <circle cx="60" cy="80" r="6.8" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="2.6"/>
        <circle cx="60" cy="81" r="1.6" fill="${stroke}"/>
        <path d="M56 80 L64 80" stroke="${stroke}" stroke-width="1.2"/>
      </g>
    </svg>`;
  }

  // 5D. CLASSIC: MINI DRAGON MASTER — FIX: mahkota 3 puncak + bola di tiap ujung + gem tengah
  const dragonBody = 'M60 32 C79 32, 88 50, 86 74 C84 91, 74 99, 60 99 C46 99, 36 91, 34 74 C32 50, 41 32, 60 32 Z';
  return `<svg viewBox="0 0 120 120" class="egg-svg w-full h-full overflow-visible" xmlns="http://www.w3.org/2000/svg" aria-label="Stage 5: Makhluk Evolusi Master">
    ${defs}${groundShadow}
    <g class="egg-body">
      <g class="egg-wing-l">
        <path d="M33 62 C10 44, 8 64, 24 73 C14 75, 18 84, 34 78 Z" fill="${accentColor}"/>
        <path d="M33 62 C10 44, 8 64, 24 73 C14 75, 18 84, 34 78 Z" fill="url(#${uid}-soft)" ${cs}/>
      </g>
      <g class="egg-wing-r">
        <path d="M87 62 C110 44, 112 64, 96 73 C106 75, 102 84, 86 78 Z" fill="${accentColor}"/>
        <path d="M87 62 C110 44, 112 64, 96 73 C106 75, 102 84, 86 78 Z" fill="url(#${uid}-soft)" ${cs}/>
      </g>
      <path d="M82 86 C98 86, 104 75, 97 70 C93 76, 88 79, 82 79 Z" fill="${accentColor}" ${cs}/>
      <g class="egg-feet">
        <ellipse cx="47" cy="103" rx="8.5" ry="4.5" fill="#F6AD55"/>
        <ellipse cx="47" cy="103" rx="8.5" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
        <ellipse cx="73" cy="103" rx="8.5" ry="4.5" fill="#F6AD55"/>
        <ellipse cx="73" cy="103" rx="8.5" ry="4.5" fill="url(#${uid}-soft)" ${cs}/>
      </g>
      <path d="M44 37 L38 25 L51 33 Z" fill="${accentColor}" ${cs}/>
      <path d="M76 37 L82 25 L69 33 Z" fill="${accentColor}" ${cs}/>
      <path d="${dragonBody}" fill="${skinColor === '#FFFDF7' ? '#FEF08A' : skinColor}"/>
      <ellipse cx="60" cy="80" rx="16" ry="14" fill="#FFFDF7" opacity="0.88"/>
      <path d="${dragonBody}" fill="url(#${uid}-shade)" ${cs}/>
      <ellipse cx="45" cy="46" rx="5" ry="9" transform="rotate(20 45 46)" fill="url(#${uid}-gloss)" opacity="0.65"/>
      <!-- Kalung zigzag -->
      <path d="M37 64 L46 72 L53 65 L60 73 L67 65 L74 72 L83 64" fill="none" stroke="${stroke}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M37 64 L46 72 L53 65 L60 73 L67 65 L74 72 L83 64" fill="none" stroke="#ECC94B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="43" cy="56" rx="4" ry="2.2" fill="#F687B3" opacity="0.72"/>
      <ellipse cx="77" cy="56" rx="4" ry="2.2" fill="#F687B3" opacity="0.72"/>
      <g class="egg-eyes">
        <circle cx="49" cy="50" r="4.5" fill="#1A202C"/>
        <circle cx="71" cy="50" r="4.5" fill="#1A202C"/>
        <circle cx="50.5" cy="48.2" r="1.6" fill="#FFFFFF"/>
        <circle cx="72.5" cy="48.2" r="1.6" fill="#FFFFFF"/>
      </g>
      <path d="M55 56 Q60 61 65 56" fill="none" ${cs}/>
      <!-- Mahkota 3 puncak + bola di tiap ujung + gem tengah -->
      <path d="M42 32 L45 15 L53 23 L60 12 L67 23 L75 15 L78 32 Z" fill="url(#${uid}-gold)" ${cs}/>
      <circle cx="45" cy="13" r="2.4" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="1.6"/>
      <circle cx="60" cy="10" r="2.8" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="1.6"/>
      <circle cx="75" cy="13" r="2.4" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="1.6"/>
      <ellipse cx="60" cy="25" rx="3" ry="2" fill="#FEF08A" stroke="${stroke}" stroke-width="1.4"/>
      <!-- Sparkles -->
      <path d="M27 22 L29 16 L31 22 L37 24 L31 26 L29 32 L27 26 L21 24 Z" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="1.5"/>
      <path d="M92 18 L93.5 13 L95 18 L100 19.5 L95 21 L93.5 26 L92 21 L87 19.5 Z" fill="url(#${uid}-gold)" stroke="${stroke}" stroke-width="1.5"/>
    </g>
  </svg>`;
}