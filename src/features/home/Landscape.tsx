function Pines({
  base,
  count,
  start,
  scale,
  color,
}: {
  base: number;
  count: number;
  start: number;
  scale: number;
  color: string;
}) {
  return (
    <g fill={color}>
      {Array.from({ length: count }, (_, i) => {
        const x = start + (i * (820 - start)) / count;
        if (base === 308 && x > 445 && x < 692) return null;
        const y =
          base === 263
            ? 240 + Math.sin(x * 0.026) * 5
            : base + Math.sin(x * 0.026) * 11 + Math.sin(x * 0.009) * 32;
        const h = (0.25 + Math.abs(Math.sin(i * 481)) * 0.75) * scale;
        return (
          <path
            key={i}
            transform={"translate(" + x + " " + y + ") scale(" + h + ")"}
            d="M-2 4V-13L-24 -9L-13 -26L-22 -23L-10 -43L-18 -40L-7 -59L-13 -57L-4 -77L-8 -74L0 -102L9 -73L4 -77L14 -56L7 -59L18 -40L11 -43L22 -22L13 -26L25 -9L2 -13V4Z"
          />
        );
      })}
    </g>
  );
}
export function Landscape() {
  return (
    <svg
      className="landscape"
      aria-hidden="true"
      viewBox="0 0 800 360"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="sky" x2=".3" y2="1">
          <stop stopColor="#201b47" />
          <stop offset=".37" stopColor="#6357b9" />
          <stop offset=".66" stopColor="#e3adf2" />
          <stop offset=".86" stopColor="#ffc3be" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="#ffe7fc" stopOpacity=".64" />
          <stop offset="1" stopColor="#efaeff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="shade">
          <stop stopColor="#161527" />
          <stop offset=".25" stopColor="#161527" stopOpacity=".9" />
          <stop offset=".72" stopColor="#201737" stopOpacity=".04" />
        </linearGradient>
        <linearGradient id="lake" x2="0" y2="1">
          <stop stopColor="#dcc4ff" />
          <stop offset="1" stopColor="#624cb1" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H800V360H0z" />
      <circle cx="584" cy="132" r="156" fill="url(#glow)" />
      <circle cx="584" cy="132" r="53" fill="#fff0e9" />
      {Array.from({ length: 125 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 1327.5) % 800}
          cy={(i * i * 47.1) % 157}
          r={i % 7 === 1 ? 1.3 : 0.7}
          fill="white"
          opacity={0.36 + (i % 5) * 0.12}
        />
      ))}
      <g fill="#ffe0f9" opacity=".5">
        <path d="M395 130l126-2 22 3 63 2-99 1zM618 109l75-3 66 4-111 1zM542 167l48-5 132-2-73 6zM426 149l39-3 55 3z" />
      </g>
      <path
        d="M150 226L320 145 355 157 404 125 420 142 444 135 505 190 549 179 570 194 625 163 655 172 730 95 800 145V305H150"
        fill="#8770c8"
      />
      <path
        d="M404 125l-18 32 18-6 26 31-5-24 19-23-24 7zM730 95l-39 65 26-16 41 30-9-18 49 22zM505 190l44-11-10 15-9-3-22 11z"
        fill="#c8a0e9"
      />
      <path
        d="M205 235l124-72 38 17 45-13 57 32 28-4 39 23 69-30 15 6 57-24 45-29 78 13v153H205Z"
        fill="#5b4ca3"
      />
      <path
        d="M170 193l172-12 122 52 58-7 26 11 114-36 73-13 65-47v148H170"
        fill="#463e8c"
      />
      <path d="M300 248H800V360H300Z" fill="url(#lake)" />
      {Array.from({ length: 68 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            (370 + ((i * 319) % 365)) +
            " " +
            (249 + ((i * i * 47) % 102)) +
            "h" +
            (6 + ((i * 67) % 64))
          }
          stroke={i % 2 ? "#e9dfff" : "#6758ab"}
          opacity=".54"
        />
      ))}
      <path
        fill="#342d72"
        d="M130 173l252 31 134 40 36 5-104 9 83 16-99 6H130zM800 144l-92 57-126 44 124 10 94-16z"
      />
      <g fill="none" stroke="#3d3167" strokeWidth="2" strokeLinecap="round">
        <path d="M464 93q7-1 11 4 0-6 8-9M493 108q5-1 8 3 2-5 7-6M442 102q4 1 7 4 1-4 4-5" />
      </g>
      <Pines count={62} base={263} scale={0.38} start={270} color="#2f2864" />
      <path
        fill="#252052"
        d="M800 190l-64 28-48 4-29 12-46 4 14 7-14 9-26 6 39 8 59 4 115 22z"
      />
      <g
        transform="translate(668,211)"
        fill="#211c4b"
        stroke="#211c4b"
        strokeWidth="3"
      >
        <path d="M-12 0l-5 42M12 0l5 42M-12 0l28 35M12 0l-28 35M-22 -3h44M-23 -29l23-11 23 11zM6 -37v-20" />
        <path fill="#ffd1a2" d="M-16-28h32v19h-32z" />
        <path d="M-7-27v19M6-27v19M-16-8h32v5h-32z" />
      </g>
      <path
        d="M0 198l323 16 98 37 25 11 14 22 64 9-33 9 66 4-35 12 51 8 67-16 15-12 79-22 66-31v115H0"
        fill="#1a183b"
      />
      <Pines count={38} base={308} scale={0.86} start={240} color="#1a183b" />
      <Pines count={18} base={292} scale={1.5} start={720} color="#191634" />
      <path
        d="M0 280l340 2 113 50 94 10 22 18H0zM565 360l94-31 18-26 123-43v100z"
        fill="#100f26"
      />
      <Pines count={18} base={361} scale={1.47} start={651} color="#100f26" />
      <path fill="url(#shade)" d="M0 0H800V360H0z" />
    </svg>
  );
}
