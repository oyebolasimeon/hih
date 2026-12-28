export const DEFAULT_STAY_COUNTRY = "Nigeria";

export type GeoCountry = {
  code: string;
  name: string;
};

export const STAY_COUNTRIES: GeoCountry[] = [
  { code: "NG", name: "Nigeria" },
  { code: "GH", name: "Ghana" },
  { code: "KE", name: "Kenya" },
  { code: "ZA", name: "South Africa" },
];

export const NIGERIA_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

const GHANA_REGIONS = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
];

const KENYA_COUNTIES = [
  "Baringo",
  "Bomet",
  "Bungoma",
  "Busia",
  "Elgeyo-Marakwet",
  "Embu",
  "Garissa",
  "Homa Bay",
  "Isiolo",
  "Kajiado",
  "Kakamega",
  "Kericho",
  "Kiambu",
  "Kilifi",
  "Kirinyaga",
  "Kisii",
  "Kisumu",
  "Kitui",
  "Kwale",
  "Laikipia",
  "Lamu",
  "Machakos",
  "Makueni",
  "Mandera",
  "Marsabit",
  "Meru",
  "Migori",
  "Mombasa",
  "Murang'a",
  "Nairobi",
  "Nakuru",
  "Nandi",
  "Narok",
  "Nyamira",
  "Nyandarua",
  "Nyeri",
  "Samburu",
  "Siaya",
  "Taita-Taveta",
  "Tana River",
  "Tharaka-Nithi",
  "Trans Nzoia",
  "Turkana",
  "Uasin Gishu",
  "Vihiga",
  "Wajir",
  "West Pokot",
];

const SOUTH_AFRICA_PROVINCES = [
  "Eastern Cape",
  "Free State",
  "Gauteng",
  "KwaZulu-Natal",
  "Limpopo",
  "Mpumalanga",
  "Northern Cape",
  "North West",
  "Western Cape",
];

const REGIONS_BY_COUNTRY: Record<string, readonly string[]> = {
  Nigeria: NIGERIA_STATES,
  Ghana: GHANA_REGIONS,
  Kenya: KENYA_COUNTIES,
  "South Africa": SOUTH_AFRICA_PROVINCES,
};

const REGION_ALIASES: Record<string, string[]> = {
  FCT: ["FCT", "Abuja", "FCT Abuja", "Federal Capital Territory"],
};

export function normalizeStayCountry(value?: string | null) {
  const raw = (value || "").trim();
  if (!raw) return DEFAULT_STAY_COUNTRY;
  const match = STAY_COUNTRIES.find(
    (country) =>
      country.name.toLowerCase() === raw.toLowerCase() ||
      country.code.toLowerCase() === raw.toLowerCase()
  );
  return match?.name || raw;
}

export function stayCountryOptions() {
  return STAY_COUNTRIES.map((country) => ({
    value: country.name,
    label: country.name,
  }));
}

export function stayRegionLabel(country?: string | null) {
  const name = normalizeStayCountry(country);
  if (name === "Nigeria") return "State";
  if (name === "Kenya") return "County";
  if (name === "South Africa") return "Province";
  return "Region";
}

export function stayRegionPlural(country?: string | null) {
  const label = stayRegionLabel(country);
  if (label === "County") return "counties";
  return `${label.toLowerCase()}s`;
}

export function stayRegionsForCountry(country?: string | null) {
  return [...(REGIONS_BY_COUNTRY[normalizeStayCountry(country)] || [])];
}

export function stayRegionOptions(country?: string | null, current?: string | null) {
  const regions = stayRegionsForCountry(country);
  const options = regions.map((region) => ({ value: region, label: region }));
  const value = (current || "").trim();
  if (value && !options.some((option) => option.value.toLowerCase() === value.toLowerCase())) {
    options.unshift({ value, label: value });
  }
  return options;
}

export function stayRegionFilterValues(region?: string | null) {
  const value = (region || "").trim();
  if (!value) return [];
  const aliases = REGION_ALIASES[value] || REGION_ALIASES[
    Object.keys(REGION_ALIASES).find((key) =>
      REGION_ALIASES[key].some((alias) => alias.toLowerCase() === value.toLowerCase())
    ) || ""
  ];
  return aliases?.length ? aliases : [value];
}

export function nigeriaStateOptions() {
  return NIGERIA_STATES.map((state) => ({ value: state, label: state }));
}
