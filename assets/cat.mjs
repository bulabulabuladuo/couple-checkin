// Hand-drawn cat illustration (inline SVG, no external assets).
// One cat, three moods. Ears, tail and face are animated purely with CSS.

export const CAT_MOOD_TEXT = Object.freeze({
  happy: '今天也在等你来贴贴～',
  celebrate: '今天也在一起啦，好开心！',
  unhappy: '昨天没等到你们俩，有点小低落…今天一起签到就会好起来！',
});

export const CAT_MOOD_LABELS = Object.freeze({
  happy: '开心的小猫',
  celebrate: '开心庆祝的小猫',
  unhappy: '有点低落的小猫',
});

export function catSvg(mood = 'happy') {
  const safeMood = ['happy', 'celebrate', 'unhappy'].includes(mood) ? mood : 'happy';
  return `
<svg class="cat-svg" viewBox="0 0 380 330" role="img" aria-label="${CAT_MOOD_LABELS[safeMood]}">
  <defs>
    <linearGradient id="catFur" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffefc"/>
      <stop offset="0.62" stop-color="#fffaf7"/>
      <stop offset="1" stop-color="#ffe9f3"/>
    </linearGradient>
    <linearGradient id="catEarPink" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd2e4"/>
      <stop offset="1" stop-color="#ff9fc8"/>
    </linearGradient>
    <radialGradient id="catShadow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#b483d6" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#b483d6" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <ellipse cx="196" cy="300" rx="122" ry="28" fill="url(#catShadow)"/>

  <!-- tail (behind body) -->
  <g class="cat-tail">
    <path d="M252 262 C306 278 342 240 331 202 C324 176 296 168 285 189"
          fill="none" stroke="#5a2b55" stroke-width="30" stroke-linecap="round"/>
    <path d="M252 262 C306 278 342 240 331 202 C324 176 296 168 285 189"
          fill="none" stroke="url(#catFur)" stroke-width="18" stroke-linecap="round"/>
  </g>

  <!-- body -->
  <g class="cat-body">
    <ellipse cx="190" cy="252" rx="83" ry="61" fill="url(#catFur)" stroke="#5a2b55" stroke-width="6"/>
    <ellipse cx="190" cy="270" rx="52" ry="34" fill="#fff7fb" opacity="0.9"/>
    <ellipse cx="148" cy="293" rx="25" ry="14" fill="#fffefc" stroke="#5a2b55" stroke-width="6"/>
    <ellipse cx="232" cy="293" rx="25" ry="14" fill="#fffefc" stroke="#5a2b55" stroke-width="6"/>
    <ellipse cx="148" cy="295" rx="8" ry="5" fill="#ffb5d2"/>
    <ellipse cx="232" cy="295" rx="8" ry="5" fill="#ffb5d2"/>
    <circle cx="139" cy="286" r="3" fill="#ffb5d2"/>
    <circle cx="148" cy="283" r="3" fill="#ffb5d2"/>
    <circle cx="157" cy="286" r="3" fill="#ffb5d2"/>
    <circle cx="223" cy="286" r="3" fill="#ffb5d2"/>
    <circle cx="232" cy="283" r="3" fill="#ffb5d2"/>
    <circle cx="241" cy="286" r="3" fill="#ffb5d2"/>
  </g>

  <!-- ears (behind head) -->
  <g class="cat-ear cat-ear-left">
    <path d="M128 122 L104 44 Q102 33 113 37 L176 78 Z"
          fill="url(#catFur)" stroke="#5a2b55" stroke-width="6" stroke-linejoin="round"/>
    <path d="M131 107 L120 62 L155 83 Z" fill="url(#catEarPink)"/>
  </g>
  <g class="cat-ear cat-ear-right">
    <path d="M252 122 L276 44 Q278 33 267 37 L204 78 Z"
          fill="url(#catFur)" stroke="#5a2b55" stroke-width="6" stroke-linejoin="round"/>
    <path d="M249 107 L260 62 L225 83 Z" fill="url(#catEarPink)"/>
  </g>

  <!-- head -->
  <g class="cat-head">
    <circle cx="190" cy="150" r="86" fill="url(#catFur)" stroke="#5a2b55" stroke-width="6"/>

    <!-- blush -->
    <ellipse cx="131" cy="186" rx="20" ry="11" fill="#ffb1cf" opacity="0.62"/>
    <ellipse cx="249" cy="186" rx="20" ry="11" fill="#ffb1cf" opacity="0.62"/>

    <!-- whiskers -->
    <g stroke="#c39abd" stroke-width="3.2" stroke-linecap="round" opacity="0.95">
      <path d="M108 168 L73 157"/>
      <path d="M107 179 L70 180"/>
      <path d="M109 190 L76 200"/>
      <path d="M272 168 L307 157"/>
      <path d="M273 179 L310 180"/>
      <path d="M271 190 L304 200"/>
    </g>

    <!-- happy face -->
    <g class="face face-happy">
      <g class="eye eye-left">
        <ellipse cx="158" cy="153" rx="11" ry="15" fill="#482650"/>
        <circle cx="162.5" cy="147" r="4.6" fill="#ffffff"/>
        <circle cx="155" cy="160" r="2.1" fill="#ffffff" opacity="0.82"/>
      </g>
      <g class="eye eye-right">
        <ellipse cx="222" cy="153" rx="11" ry="15" fill="#482650"/>
        <circle cx="226.5" cy="147" r="4.6" fill="#ffffff"/>
        <circle cx="219" cy="160" r="2.1" fill="#ffffff" opacity="0.82"/>
      </g>
      <path d="M190 186 Q181 197 172 188" fill="none" stroke="#5a2b55" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M190 186 Q199 197 208 188" fill="none" stroke="#5a2b55" stroke-width="4.5" stroke-linecap="round"/>
    </g>

    <!-- celebrating face -->
    <g class="face face-celebrate">
      <path d="M146 158 Q158 142 170 158" fill="none" stroke="#482650" stroke-width="6" stroke-linecap="round"/>
      <path d="M210 158 Q222 142 234 158" fill="none" stroke="#482650" stroke-width="6" stroke-linecap="round"/>
      <path d="M177 192 Q190 212 203 192 Q190 185 177 192 Z" fill="#ff9cc1" stroke="#5a2b55" stroke-width="4" stroke-linejoin="round"/>
      <path d="M185 201 Q190 196 195 201 Q190 207 185 201 Z" fill="#ff6fa5"/>
      <path d="M124 174 l10 5 -10 5" fill="none" stroke="#ff89b8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
      <path d="M256 174 l-10 5 10 5" fill="none" stroke="#ff89b8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
    </g>

    <!-- unhappy face -->
    <g class="face face-unhappy">
      <path d="M145 143 L171 136" fill="none" stroke="#5a2b55" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M235 143 L209 136" fill="none" stroke="#5a2b55" stroke-width="4.8" stroke-linecap="round"/>
      <g class="eye eye-left">
        <ellipse cx="158" cy="155" rx="9.5" ry="12" fill="#482650"/>
        <circle cx="161.5" cy="150" r="3.6" fill="#ffffff"/>
      </g>
      <g class="eye eye-right">
        <ellipse cx="222" cy="155" rx="9.5" ry="12" fill="#482650"/>
        <circle cx="225.5" cy="150" r="3.6" fill="#ffffff"/>
      </g>
      <path d="M190 190 Q180 201 172 193" fill="none" stroke="#5a2b55" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M190 190 Q200 201 208 193" fill="none" stroke="#5a2b55" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M238 165 Q244 175 238 180 Q232 175 238 165 Z" fill="#a7dcff" stroke="#6c9fc9" stroke-width="2" opacity="0.95"/>
    </g>

    <!-- nose -->
    <path d="M183 171 Q190 166 197 171 Q194 180 190 181 Q186 180 183 171 Z"
          fill="#ff8fbe" stroke="#5a2b55" stroke-width="3.6" stroke-linejoin="round"/>
  </g>

  <!-- collar + pendant -->
  <g class="cat-collar">
    <path d="M136 222 Q190 250 244 222" fill="none" stroke="#5a2b55" stroke-width="17" stroke-linecap="round"/>
    <path d="M136 222 Q190 250 244 222" fill="none" stroke="#b388ff" stroke-width="10" stroke-linecap="round"/>
    <circle cx="190" cy="244" r="13" fill="#ffd36e" stroke="#5a2b55" stroke-width="4.5"/>
    <path d="M190 238 c-3 -4 -8 -1 -6.6 3 c0.9 2.6 6.6 6 6.6 6 s5.7 -3.4 6.6 -6 c1.4 -4 -3.6 -7 -6.6 -3 Z" fill="#ff8cc0" opacity="0.95"/>
  </g>
</svg>`;
}
