/** A bound diary with a combination lock. All inks follow the active theme. */
export function VaultIllustration() {
  const ink = "var(--foreground)",
    paper = "var(--card)",
    wash = "var(--lilac)",
    purple = "var(--primary-solid)",
    light = "var(--on-primary)";
  return (
    <svg
      viewBox="0 0 530 434"
      aria-hidden="true"
      stroke={ink}
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      className="w-full"
    >
      <defs>
        <pattern
          id="hatching"
          patternUnits="userSpaceOnUse"
          width="5"
          height="5"
        >
          <path d="M0 5 5 0" stroke={ink} strokeWidth=".85" />
        </pattern>
        <path id="shine" d="M0-16Q1 0 13 0Q1 1 0 16Q-1 1-13 0Q-1 0 0-16Z" />
        <path
          id="cover"
          d="M101 146 309 40Q321 34 333 41L474 126Q486 134 471 143L248 264Q235 271 223 263L91 181Q71 161 101 146Z"
        />
      </defs>
      <g stroke="var(--accent)" strokeWidth="1.1" strokeDasharray="3 6">
        <path d="M44 294 311 151 502 263 236 409Z M235 257V408 M309 39V16 M475 131H521" />
        <ellipse
          cx="269"
          cy="213"
          rx="253"
          ry="145"
          transform="rotate(-19 269 213)"
        />
      </g>
      <path
        d="M61 268 310 131 497 242 249 385Q231 396 216 386L61 290Q44 277 61 268Z"
        fill="url(#hatching)"
        stroke="none"
      />
      <path
        d="M86 162 231 249 479 131V221Q479 229 468 235L244 360Q228 369 213 360L79 277Q59 264 59 225V202Q59 177 86 162Z"
        fill={purple}
      />
      <path d="M225 267 470 139V219L233 350Q213 322 225 267Z" fill={paper} />
      <path
        d="M250 283 464 166M235 309 414 210M246 333 465 211M414 225 467 196M286 300 374 251"
        strokeWidth="1.3"
        stroke="var(--accent)"
      />
      <path d="m298 285 42-23 47 29-29 4-10 22Z" fill={purple} />
      <path
        d="M88 155Q58 168 59 215Q57 257 78 271L214 355Q193 279 235 265Z"
        fill={purple}
      />
      <path
        d="M92 168Q62 184 74 246M213 343Q196 285 235 263M83 193 202 267M79 216 196 288M82 240 195 310"
        stroke={light}
        strokeWidth="1.25"
      />
      <use href="#cover" fill={purple} transform="translate(0 8)" />
      <use href="#cover" fill={wash} />
      <path
        d="M108 161 319 53 460 134 235 254Z"
        strokeWidth="1.2"
        stroke="var(--primary)"
      />
      <path d="M120 135 262 221 234 238 93 149Z" fill={purple} />
      <path
        d="M109 149 248 230"
        stroke={light}
        strokeDasharray="4 5"
        strokeWidth="1.3"
      />
      <path
        d="M398 187 365 165 319 191 355 214V254Q355 266 365 260L395 243Q400 240 400 233Z"
        fill={purple}
      />
      <path d="M358 213 397 191" stroke={light} strokeWidth="1.5" />
      <ellipse
        cx="378"
        cy="229"
        rx="7"
        ry="9"
        transform="rotate(22 378 229)"
        fill={light}
      />
      <g transform="translate(291 135)">
        <ellipse rx="89" ry="55" cy="7" fill={ink} />
        <ellipse rx="89" ry="55" fill={paper} />
        <ellipse rx="76" ry="45" strokeWidth="1.5" />
        {Array.from({ length: 32 }, (_, i) => {
          const a = (i * Math.PI) / 16;
          return (
            <path
              key={i}
              d={`M${72 * Math.cos(a)} ${41 * Math.sin(a)}L${(i % 4 ? 66 : 60) * Math.cos(a)} ${(i % 4 ? 37 : 34) * Math.sin(a)}`}
              strokeWidth={i % 4 ? 1.7 : 3}
            />
          );
        })}
        <path d="M-49-16A49 30 0 0 0 49-16V0A49 30 0 0 1-49 0Z" fill={purple} />
        <ellipse rx="49" ry="30" cy="-16" fill={purple} />
        <ellipse rx="38" ry="22" cy="-16" stroke={light} strokeWidth="1.6" />
        <path d="M-5-14a10 7 0 1 1 10 0l6 8h-22Z" fill={light} stroke="none" />
      </g>
      <path
        d="M138 327q-31-16-58-3m71 18-47 18m196 17 48-27m-19 26 21-12"
        strokeWidth="1.4"
      />
      <use href="#shine" x="107" y="78" fill={paper} />
      <use href="#shine" x="459" y="303" fill={purple} />
      <use
        href="#shine"
        x="61"
        y="107"
        stroke="var(--primary)"
        transform="translate(22 38) scale(.6)"
      />
      <use href="#shine" x="426" y="61" fill={purple} />
      <circle cx="135" cy="47" r="4" />
      <circle cx="422" cy="331" r="4" />
    </svg>
  );
}
