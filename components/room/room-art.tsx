import type { Avatar, RoomStyle } from "@/store/useCrewRoom";
import type { Product } from "@/data/mockCatalog";

function StudioWall() {
  return <g>
    <rect x="60" y="100" width="232" height="170" rx="4" fill="#0a1017" stroke="#52535a" strokeWidth="7" />
    <circle cx="241" cy="145" r="19" fill="#ffe4a1" opacity=".9" />
    <path d="M65 263v-57h30v-41h19v64h21v-73h35v92h16v-52h19v-24h21v79h24v-55h36v67z" fill="#252d39" />
    <path d="M65 263v-38h31v13h31v-41h22v46h22v-21h31v17h37v-21h23v16h24v29z" fill="#151c26" />
    <path d="M102 184h6m37 10h6m7 20h6m37 3h6m46 7h6m-94 9h6m89-28h6m-143 6h6" stroke="#f7c56a" strokeWidth="3" opacity=".7" />
    <path d="M175 102v164M63 188h225" stroke="#35353d" strokeWidth="4" />
    <path d="M59 281h237" stroke="#725d35" strokeWidth="3" />
    <rect x="311" y="113" width="90" height="131" rx="2" fill="#231d19" stroke="#6e5636" strokeWidth="3" transform="rotate(-5 356 178)" />
    <path d="M327 207l13-49 33-14 15 51-34 20z" fill="#de8562" opacity=".8" />
    <text x="354" y="229" textAnchor="middle" fill="#e9bf9a" fontSize="12" fontWeight="800" letterSpacing="2">FIGHT CLUB</text>
    <path d="M65 378h243v110H65z" fill="#32313a" stroke="#69616a" strokeWidth="3" />
    <path d="M65 421h243m-163-42v109m83-109v109" stroke="#141319" strokeWidth="5" />
    {[0, 1, 2, 3, 4, 5].map((box) => <g key={box} transform={`translate(${75 + (box % 3) * 81} ${388 + Math.floor(box / 3) * 47})`}>
      <rect width="60" height="30" rx="2" fill={["#944634", "#4b4440", "#92763e"][box % 3]} /><path d="M2 8h56" stroke="#cfb2a1" opacity=".55" /><rect x="23" y="16" width="14" height="4" rx="1" fill="#e8cfab" opacity=".6" />
    </g>)}
    <rect x="86" y="345" width="129" height="28" rx="4" fill="#161719" stroke="#5c5b61" strokeWidth="2" />
    <ellipse cx="137" cy="350" rx="34" ry="10" fill="#353339" stroke="#77747c" /><ellipse cx="137" cy="351" rx="13" ry="4" fill="#e4a641" />
    <path d="M180 345l-16 4-4 7" stroke="#b1a79c" strokeWidth="2" fill="none" />
    <rect x="232" y="307" width="49" height="68" rx="3" fill="#19191c" stroke="#606068" strokeWidth="2" /><circle cx="256" cy="349" r="13" fill="#393942" stroke="#686873" /><circle cx="256" cy="323" r="5" fill="#a27a48" />
  </g>;
}

function LoftWall() {
  return <g>
    <rect x="65" y="108" width="123" height="290" rx="56" fill="#2a1d27" stroke="#efbc9f" strokeWidth="5" />
    <rect x="73" y="116" width="107" height="274" rx="51" fill="#544552" stroke="#8e6f7e" strokeWidth="2" />
    <path d="M82 306l92-158m-91 192l91-158" stroke="#9e8394" strokeWidth="13" opacity=".23" />
    <rect x="202" y="326" width="139" height="112" rx="5" fill="#87655a" stroke="#c39682" strokeWidth="2" />
    <path d="M203 357h137m-137 36h137m-72-35v79" stroke="#5d4848" strokeWidth="3" /><path d="M256 347h30m-65 30h25m47 0h25m-97 37h25m47 0h25" stroke="#e5bfa9" strokeWidth="2.5" />
    <path d="M211 439v23m119-23v23" stroke="#715148" strokeWidth="5" />
    <path d="M219 328l-2-34 20-8 15 7v35m38 0v-23l22-8 15 6v25" stroke="#a88b82" strokeWidth="2" fill="#59382d" />
    <circle cx="263" cy="315" r="17" fill="#34282b" stroke="#b48c7a" strokeWidth="2" /><circle cx="263" cy="315" r="6" fill="#db995a" />
    <rect x="222" y="123" width="112" height="122" fill="#3b2b39" stroke="#a8817a" strokeWidth="3" />
    <path d="M236 219v-65h85v65z" fill="#c58185" /><path d="M237 210l42-52 40 52z" fill="#542c52" /><circle cx="286" cy="180" r="15" fill="#f8bc8f" />
    <text x="278" y="234" textAnchor="middle" fill="#ffd5ba" fontSize="10" fontWeight="800" letterSpacing="2">CREMA STUDIO</text>
    <path d="M382 392q-13-79 2-126m-7 85q-20-55-43-61m43 75q17-72 43-89m-39 118q30-63 49-58" stroke="#9c9a70" strokeWidth="4" fill="none" />
    <path d="M381 313q-28-48 4-63 17 34-4 63m-15 22q-44 1-38-48 28 2 38 48m28-8q-6-51 33-55-1 35-33 55m-2 45q14-33 45-39-10 29-45 39" fill="#707954" />
    <path d="M357 388h50l-7 57h-36z" fill="#b17d65" stroke="#c49478" strokeWidth="2" />
  </g>;
}

export function RoomScene({ room }: { room: RoomStyle }) {
  const loft = room === "girl";
  const accent = loft ? "#f2b092" : "#efb746";
  const wall = loft ? "#51404d" : "#302a2b";
  return <svg className="room-art" viewBox="0 0 960 600" aria-hidden="true">
    <defs>
      <radialGradient id="room-glow"><stop stopColor={loft ? "#aa6e6d" : "#8a6032"} /><stop offset="1" stopColor={wall} /></radialGradient>
      <linearGradient id="room-floor" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={loft ? "#4b383b" : "#2e2628"} /><stop offset="1" stopColor={loft ? "#261d27" : "#19191e"} /></linearGradient>
      <pattern id="room-brick" width="88" height="39" patternUnits="userSpaceOnUse"><path d="M0 0h88m0 20H0m24 0v19M69 0v20" fill="none" stroke="#dec3ab" opacity=".13" /></pattern>
    </defs>
    <path fill={wall} d="M0 0h960v600H0z" />
    <path d="M32 57h896v363H32z" fill="url(#room-glow)" />
    <path d="M32 57h896v363H32z" fill="url(#room-brick)" opacity={loft ? ".19" : ".76"} />
    <path d="M0 0h960l-32 57H32zm0 0l32 57v363L0 483zm960 0l-32 57v363l32 63z" fill={loft ? "#2b222d" : "#1c1c21"} />
    <path d="M0 483l32-63h896l32 63v117H0z" fill="url(#room-floor)" />
    <path d="M32 418h896M0 478h960M0 530h960M0 578h960M110 600l142-180M280 600l92-180m62 180l30-180m106 180l-27-180m185 180l-82-180m270 180L738 420" stroke={loft ? "#806067" : "#5e4942"} strokeWidth="2" opacity=".35" />
    <path d="M32 59h896" stroke={accent} opacity=".24" strokeWidth="17" /><path d="M33 58h894" stroke={accent} strokeWidth="3" />
    {loft ? <LoftWall /> : <StudioWall />}
    <ellipse cx="570" cy="506" rx="266" ry="46" fill="#211e24" stroke={loft ? "#8e6a70" : "#71563b"} strokeWidth="2" />
    <ellipse cx="570" cy="506" rx="241" ry="36" fill="none" stroke={accent} opacity=".35" strokeDasharray="8 8" />
    <g stroke={loft ? "#d6a995" : "#969098"} fill="none" strokeWidth="5">
      <path d="M591 443V189q0-11 12-11h270q12 0 12 11v254M574 453h38m255 0h38" />
      <path d="M592 394h292m-289-182h286" strokeWidth="3" />
    </g>
    <path d="M613 394h251l16 13H595z" fill={loft ? "#aa7f6d" : "#3a3338"} />
    <path d="M604 410h267" stroke={accent} opacity=".34" />
    <rect x="683" y="97" width="118" height="43" rx="3" fill="#231d22" stroke={accent} opacity=".94" />
    <text x="742" y="124" textAnchor="middle" fontWeight="900" fontStyle="italic" fill={accent} fontSize="22">CREMA ®</text>
  </svg>;
}

const hairPaths: Record<Avatar["hair"], string> = {
  fade: "M-46 73Q-53 26-27 16Q1 0 32 21Q52 36 46 70L37 53Q17 58-13 42Q-30 67-40 57Z",
  trenzas: "M-45 61Q-56 27-26 15Q5 0 35 19Q49 27 49 67L44 92l-10 2-5-49-10-17-7 23-9-24-11 25-8-24-7 21-12-13-4 61-11-3Z",
  mullet: "M-45 71Q-57 32-38 20Q-24 7-11 16Q8-3 30 14Q58 19 49 71l7 37-17 3-13-59Q0 58-21 39L-34 68Z",
  largo: "M-49 64Q-54 21-26 11Q2 0 29 15Q58 23 49 67l10 68-24 5-8-91Q6 41-9 35Q-21 58-35 61l-1 76-23-2Z",
  ondas: "M-49 66Q-62 53-52 39Q-57 23-38 22Q-38 5-17 14Q-7 0 8 11Q25-2 33 17Q54 12 54 31Q68 43 49 62l-14-8Q23 58 18 44Q7 54-3 42Q-12 56-23 46l-10 15Z",
};

export function RoomAvatar({ avatar, body, head }: { avatar: Avatar; body?: Product; head?: Product }) {
  const petite = avatar.silhouette === "girl";
  return <svg className="room-avatar" viewBox="-104 0 208 306" aria-hidden="true">
    <ellipse cy="294" rx="77" ry="11" fill="#131016" opacity=".8" />
    <path d={petite ? "M-41 190h82l-7 78h-27L0 219l-7 49h-27z" : "M-47 187h94l-4 79H12L0 223l-12 43h-31z"} fill="#242332" stroke="#14131b" strokeWidth="3" />
    <path d="M-36 207l7 49m66-51l-7 50" stroke="#575365" strokeWidth="2" opacity=".7" />
    <path d="M-40 260h25l12 16v11h-59v-9zm54 0h25l20 18v9H3v-10z" fill="#eae2d8" stroke="#18171d" strokeWidth="3" />
    <path d="M-61 280h54m12 0h52" stroke="#ad9f9d" strokeWidth="4" /><path d="M-41 270h19m40 0h20" stroke="#665d68" strokeWidth="2" />
    <path d="M-40 125l-22 12-16 45q-4 14 10 17l13-4 13-40m83-30l22 12 16 45q4 14-10 17l-13-4-13-40" fill={avatar.skin} stroke="#271b23" strokeWidth="3" />
    <path d="M-17 113h34v28h-34z" fill={avatar.skin} stroke="#37252b" strokeWidth="2" />
    <path d={petite ? "M-18 122l-27 6-15 26 18 12 8-14-4 43h76l-4-43 8 14 18-12-15-26-27-6q-18 16-36 0z" : "M-18 122l-32 6-19 25 24 16 8-15-5 41h84l-5-41 8 15 24-16-19-25-32-6q-18 16-36 0z"} fill={body ? "#19171e" : "#575261"} stroke="#22202a" strokeWidth="3" />
    {body && <image href={body.roomAsset2D.src} x="-80" y="108" width="160" height="107" preserveAspectRatio="none" />}
    {!body && <path d="M-16 155h32m-19 6h6" stroke="#bdb1aa" strokeWidth="2" />}
    <path d="M-41 62q-13-7-14 7 0 17 14 17m82-24q13-7 14 7 0 17-14 17" fill={avatar.skin} stroke="#37252b" strokeWidth="3" />
    <path d="M-44 52Q-43 23 0 19q43 4 44 33l-4 32q-4 28-40 36-36-8-40-36z" fill={avatar.skin} stroke="#37252b" strokeWidth="3" />
    <path d="M-25 64l14-3m23 0l14 3" stroke="#3c2828" strokeWidth="2.5" />
    <ellipse cx="-16" cy="74" rx="4.25" ry="5.5" fill="#271a22" />
    {avatar.expression === "guiño" ? <path d="M11 74q6-4 13 0" stroke="#271a22" strokeWidth="2.5" fill="none" /> : <ellipse cx="17" cy="74" rx="4.25" ry="5.5" fill="#271a22" />}
    <path d={avatar.expression === "seria" ? "M-6 98h12" : "M-8 96q8 9 16 0"} stroke="#63382e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    <path d={hairPaths[avatar.hair]} fill={avatar.hairColor} stroke="#211824" strokeWidth="2" />
    {avatar.glasses && <path d="M-33 67h27v8q-4 12-15 10-10 0-12-10zm39 0h27v8q-2 10-12 10-11 2-15-10zm-12 4h12m-43-2h4m66 0h4" stroke="#24212b" strokeWidth="3" fill="#473745" fillOpacity=".35" />}
    {head && <image href={head.roomAsset2D.src} x="-104" y="-9" width="208" height="166" preserveAspectRatio="none" />}
  </svg>;
}
