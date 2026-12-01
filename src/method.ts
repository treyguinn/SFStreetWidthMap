import { assessed, summarize, type StreetProps } from "./model.ts";

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const ds = (id: string, text: string) => link(`https://data.sf.gov/d/${id}`, text);

export function methodHtml(streets: StreetProps[], downloaded: string): string {
  const miles = (list: StreetProps[]) => list.reduce((t, p) => t + p.len, 0) / 5280;
  const used = streets.filter(assessed);
  const count = (x: StreetProps["x"]) => streets.filter((p) => p.x === x).length.toLocaleString();
  const agree = used.filter((p) => p.q);
  const n = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  const centered30 = (list: StreetProps[], depth: number) =>
    summarize(list, { need: 30, mode: "centered", depth }).shortPct.toFixed(0);

  return `<div>
  <h2>What this map measures</h2>
  <p>For each block the city classifies as a residential street, it estimates the width between the curbs, subtracts
  room for parked cars, and compares what’s left with the required width you choose. Percentages are weighted by
  street length.</p>

  <h2>Clear width</h2>
  <ul>
    <li><strong>Curb to curb:</strong> the full roadway, as if nothing were parked.</li>
    <li><strong>Parked, anywhere:</strong> curb-to-curb width minus the parking depth on each side that allows parking.</li>
    <li><strong>Parked, centered:</strong> curb-to-curb width minus twice the deeper parking side. This is the widest
    lane centered between the curbs that doesn’t overlap a parked car.</li>
  </ul>
  <p>Parallel parking depth is adjustable from 7 to 9 ft and starts at 8 ft. Diagonal and perpendicular parking is
  counted as 16 ft. These are assumptions, not measurements. At 30 ft centered, ${centered30(used, 7)}% of miles fall
  short with 7 ft lanes and ${centered30(used, 8)}% with 8 ft lanes.</p>

  <h2>Data sources</h2>
  <table>
    <tr><th>Source</th><th>Used for</th></tr>
    <tr><td>${ds("3psu-pn9h", "Streets: Active and Retired")}</td><td>Street centerlines and the residential classification</td></tr>
    <tr><td>${ds("emxt-b6yg", "Curbs and Islands")} (last updated 2016)</td><td>Curb-to-curb width, measured at 13 points per block</td></tr>
    <tr><td>${ds("h8n7-e4ns", "Right of Way Polygons")} (2014 analysis) and ${ds("4g86-grxu", "Sidewalk Widths")} (2014)</td><td>Second width estimate: right of way minus both sidewalks</td></tr>
    <tr><td>${ds("atn5-adnf", "SFMTA Digital Curb")}</td><td>Which sides of each block allow parking</td></tr>
    <tr><td>${link("https://www.openstreetmap.org/copyright", "OpenStreetMap contributors")}</td><td>Where parking is diagonal or perpendicular</td></tr>
  </table>
  <p>Downloaded ${downloaded}.</p>

  <h2>Coverage and confidence</h2>
  <p>${n(used.length)} blocks (${n(miles(used))} of ${n(miles(streets))} miles) are assessed. Not assessed: ${count("nowidth")} blocks
  with no usable width, ${count("median")} with medians or islands, ${count("noparking")} with no curb parking data and
  ${count("irregular")} with implausible widths.</p>
  <p>On ${n(agree.length)} assessed blocks (${n((100 * agree.length) / used.length)}%), the two width estimates agree
  within 2 ft. Counting only those blocks, ${centered30(agree, 8)}% of miles fall short of 30 ft centered (8 ft lanes).
  Both estimates come from city mapping, so agreement is not the same as a field check.</p>

  <h2>Limitations</h2>
  <ul>
    <li>Nothing here has been surveyed on site. Curbs may have moved since the source maps were drawn, including
    bulb-outs and other traffic calming.</li>
    <li>A block has one typical width. Pinch points near corners are not captured.</li>
    <li>A side counts as parked if it has at least 18 ft of parking curb. Driveways and short no-parking zones within
    that side are ignored, as are time-of-day restrictions.</li>
    <li>A side with no curb records is counted as having no parking, which can overstate clear width.</li>
    <li>OpenStreetMap’s angled parking records are volunteer-maintained and incomplete or out of date in places.</li>
    <li>Bus stops, bike lanes, parklets and other street features are not subtracted.</li>
    <li>This map compares widths only. It does not determine what any code requires on a particular street, or how
    firefighters could respond there.</li>
  </ul>

  <h2>Fire code reference</h2>
  <p>The ${link("https://sf-fire.org/media/2704/download?inline=", "2019 San Francisco Fire Code")}, section 503.2.1, says:</p>
  <blockquote>“Fire apparatus access roads shall have an unobstructed width of not less than 20 feet (6096mm),
  exclusive of shoulders, except for approved security gates…”</blockquote>
  <p>The code also provides for Fire Department review of projects that affect street width. Check the current edition
  and the full text before relying on it.</p>

  <h2>Download the data</h2>
  <p><a href="/data/streets.csv" download>CSV</a> · <a href="/data/streets.geojson" download>GeoJSON</a>.
  City datasets are published under the Public Domain Dedication and License. Because it includes OpenStreetMap
  information, this derived dataset is offered under the ${link("https://opendatacommons.org/licenses/odbl/", "Open Database License")}.</p>
  </div>`;
}
