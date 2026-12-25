/** Decorative highland campus at dusk. Scales without downloading a photograph. */
export default function Campus() {
  return (
    <svg aria-hidden="true" viewBox="0 0 700 610" className="campus">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#393986" stopOpacity="0"/>
          <stop offset=".36" stopColor="#8f82d5"/>
          <stop offset=".61" stopColor="#ffb599"/>
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff5cb"/><stop offset="1" stopColor="#ffbb78"/>
        </linearGradient>
        <g id="cypress">
          <path d="M0 0v-50" stroke="#172447" strokeWidth="5"/>
          <path d="M0-160C-9-152-38-22 0-17C33-23 11-141 0-160" fill="#173956"/>
          <path d="M0-160Q-38-26 0-17Z" fill="#24717a"/>
        </g>
        <g id="windows" fill="#ffdfa2" stroke="#433669" strokeWidth="3">
          {[0,32,64,96].map(x=><path key={x} d={`M${x} 0h20v32h-20z m10 0v32 m-10-21h20`}/>)}
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0H700V610H0z"/>
      <circle cx="491" cy="274" r="111" fill="#ffd9ae" opacity=".14"/>
      <circle cx="491" cy="274" r="85" fill="url(#sun)"/>
      <path fill="#ffddbf" opacity=".68" d="M44 231h206q-5-11-43-10q-38-50-79 0q-57 0-84 10M436 262h264v-18q-58-54-119 6q-94-2-145 12"/>
      <path fill="#8672b2" d="M0 314L114 258L219 326L342 269L417 310L566 247L700 312V610H0Z"/>
      <path fill="#575396" d="M0 257L100 331L168 308L369 379L503 320L542 323L700 244V610H0Z"/>
      <path fill="#28647a" d="M0 319Q238 420 425 374T700 302V610H0Z"/>
      <g fill="none" stroke="#342f68" strokeWidth="3" strokeLinecap="round">
        <path d="M243 151q11-2 17 8q5-12 17-14M297 129q7 0 11 6q4-9 11-10M280 181q6-1 10 4q2-6 9-8"/>
      </g>
      <path fill="#308882" d="M0 409Q313 349 700 396V610H0Z"/>
      <use href="#cypress" transform="translate(118 433) scale(.86)"/>
      <use href="#cypress" transform="translate(556 417) scale(1.08)"/>
      <use href="#cypress" transform="translate(592 424) scale(.76)"/>
      <path d="M151 355H532V433H151Z" fill="#f9bc8e"/>
      <path d="M151 355H532V368H151Z" fill="#dd8983"/>
      <path d="M131 358L174 314H503L550 358Z" fill="#393267"/>
      <path d="M152 355L176 315H503L522 355Z" fill="#554584"/>
      <use href="#windows" x="168" y="376"/><use href="#windows" x="397" y="376"/>
      <path d="M286 432V330L340 286L394 330V432Z" fill="#ffe0ac"/>
      <path d="M273 338L340 278L407 338" fill="none" stroke="#332b5f" strokeWidth="12"/>
      <circle cx="340" cy="332" r="15" fill="#fff4d5" stroke="#594476" strokeWidth="4"/>
      <path d="M340 322v10l7 4" stroke="#594476" fill="none" strokeWidth="3"/>
      <path d="M317 431V389a23 23 0 0 1 46 0V431" fill="#383564"/>
      <path d="M340 368V431M305 432H375" stroke="#ba7770" strokeWidth="4"/>
      <path fill="#ffc28f" d="M319 434C245 478 539 464 302 537L88 610H495C679 441 325 478 361 434Z"/>
      <path fill="#14576a" d="M0 382Q103 446 252 450L351 479Q141 501 0 609M700 357Q646 446 486 454Q576 493 700 521"/>
      <use href="#cypress" transform="translate(55 484) scale(1.55)"/>
      <use href="#cypress" transform="translate(637 471) scale(1.37)"/>
      <path fill="#182952" d="M0 448Q94 452 165 518Q236 511 294 540L120 610H0ZM700 446Q594 436 510 536L450 610H700Z"/>
      <path fill="#111e42" d="M0 491Q123 523 195 610H0ZM700 506Q538 491 408 610H700Z"/>
    </svg>
  );
}
