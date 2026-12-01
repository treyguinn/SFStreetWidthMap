# SF residential street width: data sources and feasibility (researched 2026-12-01)

All datasets are on https://data.sf.gov (license field: PDDL). Anonymous API access worked; no account used.
Segments join on CNN (street centerline ID).

| Dataset | ID | Use | Data last updated |
|---|---|---|---|
| Streets - Active and Retired | 3psu-pn9h | centerlines; classcode 5 = residential | 2026-11-30 |
| Curbs and Islands | emxt-b6yg | curb geometry, measured for width (from drawings, may not be as-built) | 2016-07-13 |
| Right of Way Polygons | h8n7-e4ns | cross-check (2014 analysis) | 2024-02-07 |
| Sidewalk Widths (2014) | 4g86-grxu | cross-check: ROW - 2 x sidewalk | 2024-06-17 |
| Digital Curb - Zones & Primary Policy | atn5-adnf | parking by blockface | 2026-11-18 |
| On-Street Parking Census | 9ivs-nf5y | space counts (surveys 2008-2014) | 2024-06-17 |
| Parking regulations | hi6h-neyh | not used; says it is not comprehensively vetted | 2026-06-13 |

No dataset found that publishes curb-to-curb width directly. UCLA street widths (streetwidths.its.ucla.edu/data)
appears to measure parcel-to-parcel (inferred, not confirmed). SF Chronicle 2021 article was paywalled, not read.

Digital Curb quirk: side_of_street only contains E or W. Use blockface_id (and geometry) to tell sides apart.

## Prototype results (preliminary)
Early figures, superseded by `pipeline/build.py` (see ../README.md).

- Residential: 10,906 segments, 814 miles. Curb width measurable on 85.2% of miles.
- Curb measurement vs ROW-minus-sidewalk (7,267 segments with both): median difference 0.0 ft, 88.9% within 2 ft.
  These share the city's basemap lineage possibly, so agreement is not field verification.
- Sanchez: mostly 44.5 ft curb to curb; 30th-Randall 30 ft.
- Percent of 664.9 analyzed miles BELOW threshold:

| Threshold | No parked cars | 7 ft lanes, anywhere | 7 ft, centered | 8 ft, anywhere | 8 ft, centered |
|---|---|---|---|---|---|
| 20 ft | 1.9 | 25.9 | 28.6 | 32.2 | 36.1 |
| 25 ft | 8.0 | 46.9 | 51.1 | 66.1 | 73.3 |
| 30 ft | 17.2 | 70.0 | 75.5 | 72.8 | 78.7 |

anywhere = width - depth x parked sides; centered = width - 2 x depth if any side has parking.

## Open issues
- Parking sides = min(2, blockfaces with any parking space); check by geometry (some segments have 3+ blockfaces,
  1,517 have only one).
- Angled/perpendicular parking not modeled (37 segments flagged by a rough census heuristic).
- Medians/islands not subtracted.
- Presidio, Treasure Island, parks mostly lack data.

## Fire code
2019 SF Fire Code 503.2.1 (https://sf-fire.org/media/2704/download?inline=): unobstructed width "not less than
20 feet"; Fire Department "may request greater minimum unobstructed vertical clearance" case by case.
A search excerpt of the American Legal "latest" text says it may request greater WIDTH or vertical clearance.
That page returned 403, so current wording is unverified.
503.4 also says certain unobstructed sidewalk/median portions (max 6 in above roadway) do not count as obstructions.
