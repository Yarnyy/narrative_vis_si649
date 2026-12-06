# County drill-down

The national map uses the shared BRFSS CSV; its linked profile plots six income-specific obesity estimates per state and the national profile for the selected year. Clicking a state line selects the state. Explore counties enters a linked county map and parallel-coordinates chart.

County data use a fixed snapshot: CDC PLACES county GIS-friendly 2025 release (2023 BRFSS modeled crude adult obesity), ACS 2019–2023 five-year B19013 median household income and B17001 poverty (below poverty / population for whom poverty status is determined), and Census TIGERweb generalized ACS2023 county boundaries. The browser requests public data by state and joins by five-digit FIPS. ACS falls back to Census Reporter for the same release if the official API is unavailable. API errors are shown and missing values remain missing. This does not estimate county obesity prevalence by income bracket; that stratification is not supplied by PLACES. County axes represent county-wide income, poverty and obesity.

Fixed bivariate classes: obesity <30%, 30–<35%, >=35%; county median income <$60k, $60k–<$90k, >=$90k. Hue encodes obesity, saturation encodes income. These are exploratory cutoffs, not clinical thresholds. Map and parallel coordinates share county selection and hover; legend filters dim nonmatching counties. County data are not tied to the national survey-year slider. Public endpoints need an internet connection; local development requires HTTP.

Sources: https://data.cdc.gov/d/i46a-9kgh ; https://api.census.gov/data/2023/acs/acs5 ; https://api.censusreporter.org ; https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2023/State_County/MapServer/12 .
