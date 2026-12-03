import type { BarDatum } from "@/kit/components/ranked-bars"

/**
 * Real demo data for /kit (no mock data in anything Kofi reviews).
 * Median monthly rent for a one-bedroom home, by London borough.
 * Source: ONS, "Private rental market in London: April 2025 to March 2026",
 * published 27 April 2026. Agreed rents collected by VOA rent officers; not
 * asking prices. Licence: Open Government Licence v3.0.
 * Same figures as content/reports/london-one-bed-rent.html.
 */
export const londonRent = {
  source: "ONS, Private rental market in London, Apr 2025–Mar 2026",
  licence: "Open Government Licence v3.0",
  londonMedian: 1600,
  rows: [
    ["Barking and Dagenham", 1350],
    ["Barnet", 1486],
    ["Bexley", 1250],
    ["Brent", 1695],
    ["Bromley", 1325],
    ["Camden", 1925],
    ["City of London", 2500],
    ["Croydon", 1250],
    ["Ealing", 1600],
    ["Enfield", 1396],
    ["Greenwich", 1600],
    ["Hackney", 2000],
    ["Hammersmith and Fulham", 1850],
    ["Haringey", 1600],
    ["Harrow", 1400],
    ["Havering", 1250],
    ["Hillingdon", 1300],
    ["Hounslow", 1550],
    ["Islington", 2000],
    ["Kensington and Chelsea", 2578],
    ["Kingston upon Thames", 1400],
    ["Lambeth", 1825],
    ["Lewisham", 1450],
    ["Merton", 1600],
    ["Newham", 1675],
    ["Redbridge", 1400],
    ["Richmond upon Thames", 1625],
    ["Southwark", 1800],
    ["Sutton", 1260],
    ["Tower Hamlets", 1850],
    ["Waltham Forest", 1400],
    ["Wandsworth", 1900],
    ["Westminster", 2552],
  ].map(([name, value]): BarDatum => ({
    name: name as string,
    label: (name as string).replace(" and ", " & "),
    value: value as number,
  })),
} as const

export const gbp = (v: number) => `£${v.toLocaleString("en-GB")}`
