import { swatches, type Journey } from "./journey";
// Original storybook artwork. Only predefined colours and geometry enter the SVG.
const svg = (x: number, y: number, s: number, body: string) =>
  '<g transform="translate(' +
  x +
  " " +
  y +
  ") scale(" +
  s +
  ')">' +
  body +
  "</g>";
const path = (d: string, fill: string, extra = "") =>
  '<path d="' + d + '" fill="' + fill + '" ' + extra + "/>";
const dot = (x: number, y: number, r: number, fill: string, opacity = 1) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  fill +
  '" opacity="' +
  opacity +
  '"/>';
function pine(x: number, y: number, s: number, lit = false) {
  return svg(
    x,
    y,
    s,
    '<ellipse rx="34" ry="8" fill="#09222b" opacity=".38"/>' +
      path("M-4 0L-3 -52H3L5 0Z", "#543e36") +
      [-18, -44, -68]
        .map((v, i) =>
          svg(
            0,
            v,
            1 - i * 0.15,
            path(
              "M0 -78L-40 -2L-14 6L0 3L35 -2Z",
              lit ? "#487966" : "#22545a",
            ) +
              path("M0 -78L0 3L35 -2Z", lit ? "#29594d" : "#103746") +
              path("M0 -78L-40 -2L-21 -18Z", lit ? "#76a478" : "#397476"),
          ),
        )
        .join(""),
  );
}
function lamp(x: number, y: number, s: number, c: string, on = true) {
  return svg(
    x,
    y,
    s,
    (on ? dot(0, -89, 139, "url(#bloom)") : "") +
      '<ellipse rx="32" ry="10" fill="#0b2129" opacity=".45"/><ellipse rx="25" ry="8" fill="#24454b"/><ellipse cy="-5" rx="25" ry="7" fill="#54706a"/>' +
      path("M-5 -5L-5 -82L6 -82L5 -5Z", "#1c3942") +
      path("M-5 -5V-82H-1V-5Z", "#759184") +
      path("M-14 -66V-74H14V-66Z", "#b18c4c") +
      dot(0, -94, 26, c) +
      dot(-6, -100, 19, on ? "#fff8cf" : "#fff", 0.52) +
      dot(-10, -106, 7, "#fff", 0.55),
  );
}
function fox(x: number, y: number, s: number) {
  return svg(
    x,
    y,
    s,
    '<ellipse rx="52" ry="12" fill="#092332" opacity=".38"/>' +
      path("M-21 -4Q-89 -2 -83 -66Q-68 -49 -44 -45Q-18 -40 -21 -4", "#de632d") +
      path(
        "M-83 -66Q-68 -49 -52 -47L-66 -36L-57 -33L-72 -23Q-88 -38 -83 -66",
        "#fff0ca",
      ) +
      path("M-24 -3L-20 -51L19 -51L27 -3Z", "#e77b32") +
      path("M-4 -2L-9 -46L15 -45L11 -2Z", "#ffeac7") +
      path("M-26 -9H-11V0H-28ZM13 -9H28V0H11Z", "#462e31") +
      path("M-27 -36L-41 -20L-29 -17L-8 -40Z", "#58c2b1") +
      path("M-31 -52L29 -48L23 -36L-24 -39Z", "#39a69d") +
      path(
        "M-42 -70L-38 -118L-12 -99L17 -99L39 -118L44 -68L5 -44Z",
        "#f09240",
      ) +
      path("M-35 -108L-20 -96L-34 -86ZM35 -108L20 -96L35 -86Z", "#793737") +
      path("M5 -44L4 -98L20 -98L45 -68Z", "#d45b2e") +
      path("M-42 -70L-23 -72L4 -59L25 -72L45 -68L5 -44Z", "#fff1d1") +
      dot(-13, -78, 4, "#32252d") +
      dot(21, -78, 4, "#32252d") +
      path("M0 -63L11 -63L6 -57Z", "#392834"),
  );
}
function house(x: number, y: number, s: number) {
  return svg(
    x,
    y,
    s,
    '<ellipse rx="185" ry="42" fill="#122f3d" opacity=".38"/>' +
      path("M71 -127V-227H102V-118", "#95533e") +
      path("M65 -220V-232H109V-220Z", "#492e35") +
      path("M-139 -111L-45 -193L46 -105V21L-139 2Z", "#d09769") +
      path("M46 -105L139 -126V-7L46 21Z", "#754549") +
      path("M-148 -102L-45 -210L56 -96L52 -78L-45 -176L-148 -85Z", "#603d3f") +
      path("M-45 -210L70 -226L165 -123L56 -96Z", "#9c4435") +
      path("M-45 -210L70 -226L125 -167L19 -140Z", "#be613e") +
      path("M-148 -102L-45 -210L56 -96L49 -87L-45 -194L-148 -88Z", "#f19557") +
      path("M56 -96L165 -123V-112L54 -85Z", "#512e37") +
      path("M-138 -88L-45 -181L46 -85L-45 -162Z", "#af6746") +
      path("M-77 11V-56Q-52 -76 -27 -52V12", "#553438") +
      path("M-70 10V-50Q-53 -66 -34 -46V11Z", "#87472f") +
      dot(-41, -17, 3, "#fbd978") +
      path("M-85 8L-18 13L-26 24L-99 19Z", "#d09d74") +
      path("M-99 19L-26 24V32L-99 28Z", "#825045") +
      [-112, 10, 83, 119]
        .map((i) =>
          svg(
            i,
            i < 50 ? -46 : -55 - (i - 83) * 0.18,
            0.96,
            dot(0, 0, 60, "url(#amber)") +
              '<rect x="-14" y="-20" width="28" height="42" fill="#ffdb84" stroke="#7c4331" stroke-width="5"/><path d="M0 -19V19M-13 0H13" stroke="#b46133" stroke-width="3"/>',
          ),
        )
        .join("") +
      dot(-45, -119, 19, "#7b4335") +
      dot(-45, -119, 14, "#ffe7a8") +
      path("M-47 -134H-43V-103H-47ZM-60 -121H-29V-117H-60Z", "#9c5131"),
  );
}
export function landscape(state: Journey) {
  const { at, spot, color, night } = state,
    c = swatches[color]!.color,
    day = at === 2 && !night,
    visitor = at === 4,
    siting = at === 3,
    lit = spot === 1;
  let seed = 523;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    many = (n: number, fn: (i: number) => string) =>
      Array.from({ length: n }, (_, i) => fn(i)).join("");
  let bg =
    '<svg xmlns="http://www.w3.org/2000/svg" class="art" aria-hidden="true" viewBox="0 0 1200 600" preserveAspectRatio="none"><style>.arrival{animation:arrive 2.6s ease-in-out both}@keyframes arrive{0%{transform:translate(-375px,192px)}34%{transform:translate(-242px,74px)}45%{transform:translate(-230px,74px)}70%{transform:translate(-120px,43px)}100%{transform:translate(0,0)}}.float{animation:float 4s ease-in-out infinite}.shine{animation:shine 3.7s ease-in-out infinite alternate}@keyframes float{50%{transform:translateY(-5px)}}@keyframes shine{to{opacity:.47}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs>' +
    '<linearGradient id="sky" x2="0" y2="1"><stop stop-color="' +
    (day ? "#488daf" : "#122a4a") +
    '"/><stop offset=".45" stop-color="' +
    (day ? "#a0d5cf" : "#46648a") +
    '"/><stop offset=".68" stop-color="' +
    (day ? "#ffe5b6" : "#e9a18c") +
    '"/></linearGradient>' +
    '<linearGradient id="meadow" x2=".3" y2="1"><stop stop-color="' +
    (day ? "#8dac6b" : "#397068") +
    '"/><stop offset="1" stop-color="' +
    (day ? "#507660" : "#103b42") +
    '"/></linearGradient>' +
    ["bloom", "amber", "moon"]
      .map(
        (id, i) =>
          '<radialGradient id="' +
          id +
          '"><stop stop-color="' +
          [c, "#ffae37", "#ffe8bc"][i] +
          '" stop-opacity=".85"/><stop offset="1" stop-color="' +
          [c, "#ffac5b", "#f8ce8b"][i] +
          '" stop-opacity="0"/></radialGradient>',
      )
      .join("") +
    '</defs><rect width="1200" height="600" fill="url(#sky)"/>' +
    (day
      ? ""
      : many(
          98,
          () =>
            dot(
              random() * 1200,
              random() * 244,
              0.45 + random() * 1.3,
              "#fff1cf",
              random() * 0.8,
            ) + "",
        )) +
    dot(727, 114, 145, "url(#moon)", 0.55) +
    (day
      ? dot(727, 114, 45, "#fff0b0")
      : path("M741 71A46 46 0 1 0 769 138A44 44 0 0 1 741 71", "#ffedba")) +
    path(
      "M0 281L109 187L203 238L438 110L647 279L790 192L903 239L1087 134L1200 210V370H0Z",
      day ? "#6b9e9a" : "#54597a",
    ) +
    path(
      "M438 110L488 222L647 279Z M1087 134L1070 250L1200 210Z",
      day ? "#4e817a" : "#383f65",
    ) +
    path(
      "M0 214L130 174L311 288L469 216L623 306L834 235L942 316L1146 206L1200 223V393H0Z",
      day ? "#466f68" : "#263f5c",
    ) +
    many(98, (i) =>
      svg(
        i * 13,
        330 + Math.sin(i * 0.2) * 13,
        0.24 + random() * 0.47,
        path("M-26 0L0 -99L26 0Z", day ? "#497366" : "#1b3d4f"),
      ),
    ) +
    path(
      "M0 311Q200 281 470 332Q780 360 1200 304V477H0Z",
      day ? "#70b7b7" : "#427588",
    ) +
    many(73, () =>
      path(
        "M" +
          random() * 1200 +
          " " +
          (323 + random() * 124) +
          "h" +
          (8 + random() * 46) +
          "v1h-14Z",
        "#d3ece0",
        'opacity=".3"',
      ),
    ) +
    path("M0 391Q348 435 720 333Q980 275 1200 337V600H0Z", "url(#meadow)") +
    many(85, () =>
      dot(
        random() * 1200,
        405 + random() * 185,
        0.5 + random() * 2,
        random() > 0.52 ? "#b2c58d" : "#6d9c82",
        0.44,
      ),
    );
  if (visitor) {
    bg +=
      path(
        "M583 600L756 455L555 327L576 327L823 431L1111 327L1136 327L910 443L1065 600Z",
        "#9d8264",
      ) +
      path(
        "M706 600L800 453L663 370L844 444L1032 377L888 459L1001 600Z",
        "#b29a73",
      );
    for (const x of [500, 600, 665, 1020, 1130, 1198])
      bg += pine(x, 352 + random() * 65, 1 + random() * 0.6);
    bg +=
      pine(949, 360, 1.9) +
      pine(888, 368, 1.05) +
      pine(793, 389, 1.55) +
      pine(1199, 500, 2.48) +
      pine(487, 485, 1.8);
    if (lit) bg += lamp(1010, 430, 1.15, c);
    bg += svg(
      826,
      619,
      1.17,
      path("M-77 -13L-82 -86L-39 -58L34 -58L82 -86L76 -16Z", "#b55730") +
        path("M-72 -14L-74 -76L-37 -53H28L74 -76L71 -17Z", "#ed893c") +
        path("M-46 -55H29L6 -36Z", "#f7ad56") +
        path("M-74 -18L-72 -6L67 -6L72 -19Z", "#6ec5a7"),
    );
  } else {
    bg +=
      path(
        "M335 600L600 458L438 384L460 382L667 440Q770 415 866 354L908 367Q824 432 711 466L533 600Z",
        day ? "#d5bb82" : "#907960",
      ) +
      path(
        "M449 600L672 450L511 402L666 445Q796 412 883 353L896 360Q808 428 693 458L497 600Z",
        day ? "#eedca0" : "#ac9064",
      );
    for (const x of [559, 617, 656, 738, 814, 1002, 1056, 1104, 1165])
      bg += pine(x, 331 + random() * 36, 0.57 + random() * 0.77, day);
    bg += house(940, 335, 1.04);
    if (siting && spot === 0) bg += lamp(952, 388, 0.78, c);
    bg +=
      pine(1096, 405, 1.6, day) +
      pine(1170, 467, 2.23, day) +
      pine(780, 383, 1.16, day) +
      pine(726, 367, 0.67, day) +
      pine(534, 376, 0.66, day);
    if (lit && (siting || at === 5)) bg += lamp(731, 464, 0.85, c);
    if (at === 2) {
      bg +=
        '<ellipse cx="871" cy="492" rx="253" ry="67" fill="#122537" opacity=".55"/>' +
        path("M598 479L867 395L1148 467L888 566L598 502Z", "#653f36") +
        path("M598 479L864 386L1148 455L888 546Z", "#ba7f51") +
        path("M598 479L854 427L1148 455L888 546Z", "#9b623f") +
        lamp(875, 469, 2.61, c, night);
    } else if (at === 5)
      bg += '<g class="arrival">' + fox(901, 391, 0.85) + "</g>";
    else if (at === 1) {
      bg +=
        path("M577 508L878 394L1183 462L882 593Z", "#784434") +
        path("M620 481L775 412L905 444L1029 383L1130 455L906 552Z", "#623933") +
        path("M625 469L785 398L897 437L1027 374L1130 445L906 538Z", "#f4d999") +
        path("M625 469Q774 367 897 437L906 538Q827 472 625 469Z", "#ffeed0") +
        path("M897 437Q928 377 1027 374L1130 445Q960 446 906 538Z", "#fff6df") +
        path("M897 437L915 518L903 548L885 552L903 518Z", "#c4532c");
      for (let i = 0; i < 4; i++)
        bg += path(
          "M" +
            (704 + 33 * i) +
            " " +
            (443 + i * 10) +
            "q67 -34 " +
            (164 - 30 * i) +
            " 6 M925 " +
            (440 + i * 16) +
            "q36 -31 " +
            (100 + i * 18) +
            " -37",
          "none",
          'stroke="#bca378" stroke-width="4"',
        );
    } else if (!siting) bg += fox(847, 514, 1.28);
  }
  bg +=
    pine(47, 490, 2.9, day) +
    pine(273, 478, 1.5, day) +
    pine(1242, 616, 2.2, day) +
    path(
      "M0 528L103 492L317 556L406 600H0ZM920 600L1104 554L1200 507V600Z",
      day ? "#3a6154" : "#0a303a",
    ) +
    '<g class="shine">' +
    many(48, () =>
      dot(
        random() * 1200,
        343 + random() * 240,
        1 + random() * 2,
        "#ffdf85",
        0.3 + random() * 0.65,
      ),
    ) +
    "</g>";
  if (at === 0)
    bg += svg(
      921,
      425,
      1,
      '<g class="float">' +
        path("M-34 -19L26 -29L32 12L-28 22Z", "#fff1c6") +
        path("M-34 -19L0 1L26 -29Z", "#e7be76") +
        dot(0, -1, 7, "#ba4736") +
        "</g>",
    );
  return (
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(bg + "</svg>")
  );
}
