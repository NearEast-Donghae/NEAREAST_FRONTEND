// PR #1 schematic artwork. These paths are illustration, not routing geometry.
const ICONS = {
 arrow:'M4 12h15m-6-6 6 6-6 6', back:'M20 12H5m6-6-6 6 6 6', close:'m6 6 12 12M6 18 18 6',
 plus:'M12 5v14M5 12h14', minus:'M5 12h14', check:'m5 12 4 4L19 6',
 heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
 save:'M6 3h12v18l-6-4-6 4V3Z', pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 train:'M7 3h10l2 3v11H5V6l2-3ZM5 10h14M8 20l-2 2m10-2 2 2M8 14h1m6 0h1M12 3v7',
 camera:'M3 7h4l2-3h6l2 3h4v13H3V7ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 cup:'M4 5h12v9a6 6 0 0 1-12 0V5Zm12 1h2a3 3 0 0 1 0 6h-2M3 22h15',
 calendar:'M4 5h16v16H4V5ZM8 2v6m8-6v6M4 10h16M8 14h2m4 0h2m-8 4h2',
 grid:'M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7Z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6', send:'M12 20V4m-6 6 6-6 6 6',
 compass:'m15 9-3 6-3-3 6-3ZM22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 book:'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3V4Zm9 2v16',
 external:'M14 3h7v7m0-7L10 14M10 3H3v18h18v-7', clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.arrow}"/></svg>`;

function mapArt(){let contours='';for(let index=0;index<40;index++){const x=-410+index*13;contours+=`<path class="topo" d="M${x-60},-600L${x},-10 C${x+240},110 ${x+60},210 ${x+190},320 S${x+180},530 ${x+300},720L${x+420},1300"/>`}return `<svg class="map-art" viewBox="0 0 600 720" preserveAspectRatio="xMidYMid slice" role="group" aria-label="동해 지역 개념도. 실제 길찾기용 지도가 아닙니다."><defs><linearGradient id="sea" x2="1" y2="1"><stop stop-color="#212123"/><stop offset="1" stop-color="#181818"/></linearGradient><radialGradient id="mapGlow"><stop stop-color="#6c6c70" stop-opacity=".18"/><stop offset="1" stop-color="#1c1d1e" stop-opacity="0"/></radialGradient></defs><rect width="600" height="720" fill="url(#sea)"/><g id="mapScaleGroup" style="transform-origin:300px 360px;transform:${mapTransform()}"><path class="land" d="M-600 -600H262L267 0L270 45 281 90 290 122 296 165 307 204 323 234 353 245 373 272 384 308 364 330 374 365 384 400 397 442 404 475 418 500 411 528 430 551 460 565 476 598 481 626 489 646 500 680 515 720L545 1300H-600Z"/>${contours}<path class="coast" d="M262 -600L267 0L270 45 281 90 290 122 296 165 307 204 323 234 353 245 373 272 384 308 364 330 374 365 384 400 397 442 404 475 418 500 411 528 430 551 460 565 476 598 481 626 489 646 500 680 515 720L545 1300"/><path class="road" d="M210 0Q212 180 254 238T295 400L335 520 372 720M80 380L290 355 360 340M130 520L376 515M190 150L275 135M206 650L450 615M150 440L371 422M220 350L200 500 284 690"/><path class="road" d="M0 247L270 270 327 288M0 590L350 570 447 585M210 0L190 186 230 311 264 390 300 500 342 620 370 720"/><path class="rail" d="M236 -600L240 -10C245 100 266 170 272 220S285 280 293 325L310 356 335 397 350 448 376 515 403 558 428 592 447 650 460 730L500 1300"/><path class="rail" d="M293 325Q308 290 314 265"/><ellipse cx="300" cy="330" rx="230" ry="300" fill="url(#mapGlow)"/><text class="area" x="70" y="300">동해시</text><text class="label" x="130" y="160">망상동</text><text class="label" x="185" y="340">발한동</text><text class="label" x="188" y="454">천곡동</text><text class="label" x="255" y="556">송정동</text><text class="label" x="302" y="647">북평동</text><text class="sea-label" x="439" y="380" transform="rotate(90 439 380)">East Sea</text><g id="mapMarkers">${mapMarkers()}</g></g></svg>`}
