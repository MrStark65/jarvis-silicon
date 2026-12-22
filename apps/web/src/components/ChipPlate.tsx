// Isometric package illustration drawn in a shared, square die coordinate system.
export default function ChipPlate({research}:{research:boolean}){
  const pins=Array.from({length:22},(_,i)=>i*8+16);
  return <svg className="js-plate" viewBox="0 0 440 350" aria-hidden="true">
    <defs>
      <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".8" fill="#90c7d8" opacity=".35"/>
      </pattern>
      <pattern id="cells" width="46" height="46" patternUnits="userSpaceOnUse">
        <rect width="44" height="44" fill="#243e50" stroke="#83b6c5"/>
        {pins.slice(0,8).map((p,i)=><path key={p} d={`M3 ${4+i*2}h37 M${4+i*2} 22v19`} stroke="#91cad0" strokeWidth=".8"/>)}
        <path d="M23 23h17v17H23Z" fill="#bc8551" stroke="#ffd59c"/>
        <path d="M25 25h13v13H25Z" fill="#283a44"/>
      </pattern>
      <linearGradient id="plate"><stop stopColor="#42667a"/><stop offset=".52" stopColor="#182e40"/><stop offset="1" stopColor="#0f1a29"/></linearGradient>
      <linearGradient id="gold"><stop stopColor="#ffdf99"/><stop offset=".55" stopColor="#ae602a"/><stop offset="1" stopColor="#ffbd56"/></linearGradient>
      <radialGradient id="aura"><stop stopColor="#328e94" stopOpacity=".3"/><stop offset="1" stopColor="#142330" stopOpacity="0"/></radialGradient>
    </defs>
    <rect width="440" height="350" fill="url(#dots)"/>
    <ellipse cx="220" cy="190" rx="215" ry="150" fill="url(#aura)"/>
    <g stroke="#85b3be" strokeDasharray="3 5" opacity=".6">
      {[66,220,374].map(x=><path key={x} d={`M${x} 104v132`}/>)}
    </g>
    {[227,174,107].map((y,i)=><g key={i} transform={`translate(220 ${y+(research?(i-1)*24:0)}) scale(${i===2?.84:1})`}>
      <path d="M-154 0v11l154 86 154-86V0Z" fill={i===1?"url(#gold)":"#203345"} stroke="#799ba6"/>
      <g transform="matrix(.77 .43 -.77 .43 0 -86)">
        <rect width="200" height="200" fill="url(#plate)" stroke={i===1?"#ffbb62":"#a4cdda"} strokeWidth="2"/>
        {[0,90,180,270].map(a=><g key={a} transform={`rotate(${a} 100 100)`}>
          {pins.map((x,j)=><g key={x}>
            <path d={`M${x} 9v${9+j%3*3}L100 100`} stroke={i===1?"#fbaa50":"#72acb7"} strokeWidth=".8"/>
            <rect x={x-2} y="3" width="4" height="7" fill="#ffd182"/>
          </g>)}
        </g>)}
        <rect x="25" y="25" width="150" height="150" fill="#0d1926" stroke="#ffbc61" strokeWidth="2"/>
        <rect x="31" y="31" width="138" height="138" fill="url(#cells)"/>
        {i===2&&<><rect x="72" y="72" width="56" height="56" fill="url(#gold)"/><rect x="76" y="76" width="48" height="48" fill="#101d29"/><path d="M85 100l15-10 15 10-15 10Z" fill="#ffc468"/></>}
      </g>
    </g>)}
    {[24,416].map(x=>[24,326].map(y=><path key={x+y} d={`M${x-5} ${y}h10m-5 -5v10`} stroke="#64838c"/>))}
  </svg>;
}
